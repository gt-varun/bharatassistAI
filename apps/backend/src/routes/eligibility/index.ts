import { Router, Response, NextFunction } from 'express';
import { sendSuccess, sendError } from '../../utils/response.js';
import { optionalAuth, AuthRequest } from '../../middlewares/auth.js';
import { UserModel } from '../../models/User.js';
import { getSchemeBySlugOrId } from '../../services/ai/retrievalService.js';
import { CitizenProfileModel } from '../../models/CitizenProfile.js';
import { EligibilityResultModel } from '../../models/EligibilityResult.js';
import { generateEligibilityQuestions } from '../../services/eligibility/questionGenerator.js';
import { evaluateEligibility } from '../../services/eligibility/ruleEngine.js';
import {
  findAlternativeSchemes,
  AlternativeSchemeRecommendation
} from '../../services/eligibility/alternativeSchemeFinder.js';
import { SchemeModel } from '../../models/Scheme.js';
import { localiseScheme } from '../../services/ai/retrievalService.js';

const router = Router();

/** Fetch and deterministically assess real schemes for assistant discovery. */
router.get('/matches', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = String(req.query.q ?? '').trim();
    const lang = String(req.query.lang ?? req.user?.preferredLanguage ?? 'en').split('-')[0];
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 30));
    const education = /education|educational|school|college|student|scholarship|study|ಶಿಕ್ಷಣ|ಎಜುಕೇಶನ್|ಸ್ಕೀಮ್|ವಿದ್ಯಾರ್ಥಿ|ವಿದ್ಯಾರ್ಥಿವೇತನ|கல்வி|மாணவர்|విద్య|విద్యార్థి|పథక|शिक्षा|छात्र|छात्रवृत्ति|योजन|تعلیم|تعلیمی|വിദ്യാഭ്യാസ|വിദ്യാർത്ഥി|പദ്ധതി|શિક્ષણ|વિદ્યાર્થી|યોજના|শিক্ষা|ছাত্র|প্রকল্প|ਸਿੱਖਿਆ|ਵਿਦਿਆਰਥੀ|ਸਕੀਮ/i.test(query);
    const agriculture = /farmer|farming|agriculture|ಕೃಷಿ|ರೈತ|விவசாய|రైతు|వ్యవసాయ|किसान|खेती|कृषि|کسان|زراعت|കർഷകൻ|കൃഷി|ખેડૂત|ખેતી|কৃষক|কৃষি|ਕਿਸਾਨ|ਖੇਤੀ/i.test(query);
    const women = /women|woman|girl|ಮಹಿಳೆ|பெண்கள்|మహిళ|महिला|عورت|സ്ത്രീ|મહિલા|নারী|ਔਰਤ/i.test(query);
    const category = education ? 'education' : agriculture ? 'farmer' : women ? 'women' : null;
    const asksForEligibility = /eligible|eligibility|qualify|ಅರ್ಹ|தகுதி|అర్హ|पात्र|योग्य|اہل|യോഗ്യത|પાત્ર|যোগ্য|ਯੋਗ/i.test(query);
    const profile = req.user?.userId
      ? await CitizenProfileModel.findOne({ userId: req.user.userId }).lean()
      : null;
    const records = await SchemeModel.find({ status: { $ne: 'closed' }, dataReviewStatus: 'verified' }).lean();
    const matches = records
      .map((scheme: any) => {
        const text = [scheme.name, scheme.shortDescription, scheme.fullDescription, scheme.eligibilitySummaryPlain, ...(scheme.targetSegments ?? [])].join(' ');
        const relevant = !category || (category === 'education'
          ? /student|education|school|college|scholar|ಶಿಕ್ಷಣ|ವಿದ್ಯಾರ್ಥ|கல்வி|విద్య|शिक्षा|छात्र|تعلیم|വിദ്യാഭ്യാസ|શિક્ષણ|শিক্ষা|ਸਿੱਖਿਆ/i.test(text)
          : category === 'farmer'
            ? /farmer|agri|ಕೃಷಿ|ರೈತ|விவசாய|వ్యవసాయ|किसान|खेती|زراعت|കൃഷി|ખેતી|কৃষি|ਖੇਤੀ/i.test(text)
            : /women|girl|female|ಮಹಿಳ|பெண|మహిళ|महिला|عورت|സ്ത്രീ|મહિલા|নারী|ਔਰਤ/i.test(text));
        const result = evaluateEligibility(scheme.eligibilityRules, profile ? { ...profile, state: profile.currentState ?? profile.state } : {});
        return { scheme, result, relevant };
      })
      .filter(({ relevant, result }: any) => relevant && (!asksForEligibility || result.status !== 'not_eligible'))
      .sort((a: any, b: any) => {
        const rank = (status: string) => status === 'eligible' ? 0 : status === 'partially_eligible' ? 1 : 2;
        return rank(a.result.status) - rank(b.result.status) || String(a.scheme.name).localeCompare(String(b.scheme.name));
      })
      .slice(0, limit)
      .map(({ scheme, result }: any) => ({ scheme: localiseScheme(scheme, lang), status: result.status, reasons: result.reasons, missingRequirements: result.missingRequirements }));

    return sendSuccess(res, { matches, category, profileAvailable: Boolean(profile) });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/eligibility/:schemeId/questions
 * Returns dynamic, scheme-specific eligibility questions.
 * Pre-fills answers with citizen profile data if authenticated.
 */
router.get(
  '/:schemeId/questions',
  optionalAuth,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { schemeId } = req.params;
      if (!schemeId || schemeId.trim() === '') {
        return sendError(res, 'Scheme identifier is required', 400, 'BAD_REQUEST');
      }

      // Load Scheme record from shared retrieval service
      const scheme = await getSchemeBySlugOrId(schemeId);
      if (!scheme) {
        return sendError(res, `Scheme not found for key: ${schemeId}`, 404, 'SCHEME_NOT_FOUND');
      }

      // Load CitizenProfile if authenticated
      let profile = null;
      if (req.user?.userId) {
        profile = await CitizenProfileModel.findOne({ userId: req.user.userId }).lean();
      }

      // Generate questions (pre-filled if profile is present)
      const questions = generateEligibilityQuestions(
        scheme.eligibilityRules,
        profile ?? undefined
      );

      return sendSuccess(res, {
        schemeId: String(scheme._id || scheme.slug),
        schemeName: scheme.name,
        questions
      });
    } catch (error) {
      return next(error);
    }
  }
);

/**
 * POST /api/eligibility/:schemeId/evaluate
 * Evaluates submitted answers against scheme eligibility rules deterministically.
 * Suggests alternative schemes if not eligible.
 * Persists evaluation outcome to `eligibilityResults` collection if authenticated.
 */
router.post(
  '/:schemeId/evaluate',
  optionalAuth,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { schemeId } = req.params;
      if (!schemeId || schemeId.trim() === '') {
        return sendError(res, 'Scheme identifier is required', 400, 'BAD_REQUEST');
      }

      // Load Scheme record from shared retrieval service
      const scheme = await getSchemeBySlugOrId(schemeId);
      if (!scheme) {
        return sendError(res, `Scheme not found for key: ${schemeId}`, 404, 'SCHEME_NOT_FOUND');
      }

      // Extract submitted answers from request body
      const answers = req.body?.answers ?? req.body;
      if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
        return sendError(res, 'Valid submitted answers object is required', 400, 'BAD_REQUEST');
      }

      // Load CitizenProfile if user is authenticated
      let profile: Record<string, any> = {};
      if (req.user?.userId) {
        const dbProfile = await CitizenProfileModel.findOne({ userId: req.user.userId }).lean();
        if (dbProfile) {
          profile = dbProfile;
        }
      }

      // Merge user profile with submitted answers (answers override profile values)
      const mergedInput = {
        ...profile,
        ...answers
      };

      // Run deterministic rule engine
      const evalResult = scheme.dataReviewStatus === 'needs_review'
        ? {
            status: 'partially_eligible' as const,
            reasons: [],
            missingRequirements: [
              'The official scheme record has not been reviewed and its eligibility rules are not yet confirmed.'
            ]
          }
        : evaluateEligibility(scheme.eligibilityRules, mergedInput);

      // Search alternative schemes if not fully eligible
      let alternativeSchemes: AlternativeSchemeRecommendation[] = [];
      if (evalResult.status !== 'eligible') {
        alternativeSchemes = await findAlternativeSchemes(scheme, mergedInput, evalResult);
      }

      // Persist outcome in eligibilityResults collection if user is authenticated
      if (req.user?.userId && scheme._id) {
        const altObjectIds = alternativeSchemes
          .map((alt) => alt.schemeId)
          .filter((id) => id.match(/^[0-9a-fA-F]{24}$/));

        await EligibilityResultModel.findOneAndUpdate(
          { userId: req.user.userId, schemeId: scheme._id },
          {
            userId: req.user.userId,
            schemeId: scheme._id,
            status: evalResult.status,
            reasons: evalResult.reasons,
            missingRequirements: evalResult.missingRequirements,
            alternativeSchemeIds: altObjectIds,
            answeredAt: new Date()
          },
          { upsert: true, new: true }
        );
      }

      return sendSuccess(res, {
        schemeId: String(scheme._id || scheme.slug),
        schemeName: scheme.name,
        status: evalResult.status,
        reasons: evalResult.reasons,
        missingRequirements: evalResult.missingRequirements,
        alternativeSchemes
      });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;

import type { Scheme, ConversationMessage, CitizenProfile } from '@bharatassist/shared-types';
import { ConversationModel } from '../../models/Conversation.js';
import { CitizenProfileModel } from '../../models/CitizenProfile.js';
import { SchemeModel } from '../../models/Scheme.js';
import { rankSchemes } from '../recommendations/scoringService.js';
import { searchSchemes, getSchemeBySlugOrId } from '../ai/retrievalService.js';
import { callAI, buildCacheKey } from '../ai/aiGateway.js';
import { ASSISTANT_PROMPT_VERSION } from '../ai/prompts.js';
import { classifyIntent, intentFraming, normalizeAssistantQuery, publicDiscoverySegmentFor, type AssistantIntent } from './intentClassifier.js';
import { logger } from '../../utils/logger.js';

/**
 * The RAG pipeline behind POST /api/assistant/message.
 *
 * The non-negotiable shape (docs/rules.md #16-17): retrieve first, ground the
 * model in only what retrieval returned, and log which scheme records every
 * fact-shaped answer came from. If retrieval finds nothing, the model is
 * never called at all — there is no code path where the assistant can
 * improvise a plausible-sounding answer over an empty result set.
 *
 * Calls go through the AI Gateway (services/ai/aiGateway.ts), not
 * geminiClient.ts directly — that's what attaches prompt-version tagging,
 * response caching, and explainability metadata without this file having
 * to reinvent any of it.
 */

const MAX_CONTEXT_SCHEMES = 3;
const RESPONSE_CACHE_TTL_MS = 5 * 60 * 1000;

const NO_MATCH_TEXT =
  "I couldn't find a scheme on the register that matches this. Try adding your state, occupation, or " +
  'the kind of help you need, or search the register directly. I only answer from verified scheme records, ' +
  'so I will not guess at one.';

const MODEL_UNAVAILABLE_TEXT =
  "The assistant couldn't reach the language model just now. The records it would have drawn from are " +
  'linked below — open them directly, or try again in a moment.';

export interface AssistantMessageInput {
  message: string;
  /** Optional scheme slug/id the conversation is scoped to (e.g. arrived via "Explain this simpler"). */
  schemeId?: string;
  /** Previous turn's grounded scheme references, for follow-up questions. */
  contextSchemeIds?: string[];
  /** Continue an existing conversation; omitted or unrecognised starts a new one. */
  conversationId?: string;
  /** Absent for a guest — guest turns are answered but never persisted. */
  userId?: string;
  language?: string;
}

export interface AssistantSourceRef {
  id: string;
  slug: string;
  name: string;
}

/**
 * Debugging/audit metadata about how this specific turn was answered — not
 * persisted to `conversations` (that shape is frozen per
 * docs/scheme-database.md §8), only returned on the live API response.
 */
export interface AssistantExplainability {
  provider: 'ollama' | 'groq' | 'gemini' | 'offline';
  model: string;
  promptVersion: string;
  retrievedChunks: number;
  latencyMs: number;
  cacheHit: boolean;
  generatedAt: string;
}

export interface AssistantMessageOutput {
  conversationId: string | null;
  content: string;
  sourceSchemeIds: string[];
  sources: AssistantSourceRef[];
  noMatch: boolean;
  intent: AssistantIntent;
  /** Absent for the empty-retrieval short-circuit — there was no model call to explain. */
  explainability?: AssistantExplainability;
}

function formatSchemeForContext(scheme: Scheme): string {
  const lines = [
    `Scheme: ${scheme.name}`,
    `Level: ${scheme.level}${scheme.state ? ` (${scheme.state})` : ' (central, all states)'}`,
    `Benefit: ${scheme.benefitSummary.slice(0, 240)}`,
    `Eligibility: ${scheme.eligibilitySummaryPlain.slice(0, 240)}`
  ];
  lines.push(`Application mode: ${scheme.applicationMode}`);
  for (const field of (scheme.applicationFields ?? []).slice(0, 8)) {
    lines.push(`Application step — ${field.fieldName}: ${field.instructions}${field.mandatory ? ' (required)' : ''}`);
  }
  for (const document of (scheme.requiredDocuments ?? []).slice(0, 8)) {
    lines.push(`Document — ${document.label}: ${document.howToObtain}${document.mandatory ? ' (required)' : ' (if applicable)'}`);
  }
  lines.push(`Official portal: ${scheme.officialPortalUrl}`);
  return lines.join('\n');
}

type ProfileContextFields = Pick<
  CitizenProfile,
  'currentState' | 'state' | 'age' | 'gender' | 'occupationCategory' | 'incomeBand' | 'category' | 'disabilityStatus'
>;

/**
 * A short, factual line about the citizen's own profile — supplementary
 * personalization only. The system instruction is explicit that this never
 * substitutes for the Eligibility Checker's determination (docs/rules.md
 * #18 still applies to every word the model produces from this).
 */
export function buildProfileContext(profile: Partial<ProfileContextFields> | null | undefined): string | null {
  if (!profile) return null;
  const parts: string[] = [];
  const citizenState = profile.currentState ?? profile.state;
  if (citizenState) parts.push(`state: ${citizenState}`);
  if (profile.occupationCategory) parts.push(`occupation: ${profile.occupationCategory}`);
  if (typeof profile.age === 'number') parts.push(`age: ${profile.age}`);
  if (profile.gender) parts.push(`gender: ${profile.gender}`);
  if (profile.incomeBand) parts.push(`income band: ${profile.incomeBand}`);
  if (profile.category) parts.push(`social category: ${profile.category}`);
  if (profile.disabilityStatus) parts.push('has a recorded disability status');

  if (!parts.length) return null;
  return (
    'Citizen profile on file (use only to phrase the answer more specifically to their situation — ' +
    `never to declare eligibility yourself): ${parts.join(', ')}.`
  );
}

function buildSystemInstruction(intent: AssistantIntent, language: string): string {
  const languageNames: Record<string, string> = {
    en: 'English', hi: 'Hindi', kn: 'Kannada', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam',
    mr: 'Marathi', gu: 'Gujarati', bn: 'Bengali', pa: 'Punjabi', ur: 'Urdu'
  };
  const responseLanguage = languageNames[language.split('-')[0]] || 'English';
  return [
    'You are BharatAssist AI, a grounded assistant for Indian government scheme discovery. Follow these rules without exception:',
    '1. State only facts that appear in the "Retrieved scheme records" context you are given. Never invent a scheme name, eligibility rule, benefit amount, document, or deadline.',
    "2. You never calculate or declare whether the citizen is eligible for a scheme. Explain the eligibility criteria from the record, then tell them to use that scheme's Eligibility Checker for an official Eligible / Partially Eligible / Not Eligible result.",
    '3. When you name a scheme, use its exact name as given in the retrieved records.',
    `4. Reply only in ${responseLanguage}. Every explanatory sentence, greeting, and follow-up question must be in ${responseLanguage}; never switch to English. Keep scheme names exactly as written in the retrieved record.`,
    '5. Keep the answer concise and in plain language. Define any government term you have to use.',
    '6. If a citizen profile is included in the context, you may use it to make your phrasing more specific to their situation — it never changes rule 2.',
    intentFraming(intent)
  ].join('\n');
}

/**
 * Runs the full grounded pipeline for one citizen message and returns the
 * assistant's reply. Persists the turn to `conversations` only when a
 * `userId` is present — guest sessions stay ephemeral per docs/prd.md §11.10.
 */
export async function handleAssistantMessage(
  input: AssistantMessageInput
): Promise<AssistantMessageOutput> {
  const { message, schemeId, userId, language = 'en' } = input;
  const searchMessage = normalizeAssistantQuery(message);
  const intent = classifyIntent(searchMessage);
  const languageKey = language.split('-')[0];
  const featuresByLanguage: Record<string, string> = {
    en: 'I can help you find government schemes for your situation, show profile-based matches, explain eligibility and benefits in simple words, compare schemes, list documents and application steps, and search the scheme register. You can speak or type in your selected language. I cannot submit a government application for you; you apply on the official portal.',
    hi: 'मैं आपकी स्थिति के अनुसार सरकारी योजनाएँ ढूँढ़ सकता हूँ, आपकी प्रोफ़ाइल से मेल खाने वाली योजनाएँ दिखा सकता हूँ, पात्रता और लाभ सरल भाषा में समझा सकता हूँ, योजनाओं की तुलना कर सकता हूँ और आवेदन के चरण व दस्तावेज़ बता सकता हूँ। आप चुनी हुई भाषा में बोल या लिख सकते हैं। मैं सरकारी आवेदन जमा नहीं करता; आवेदन आधिकारिक पोर्टल पर करें।',
    kn: 'ನಿಮ್ಮ ಪರಿಸ್ಥಿತಿಗೆ ತಕ್ಕ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳನ್ನು ಹುಡುಕಲು, ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ಗೆ ಹೊಂದುವ ಯೋಜನೆಗಳನ್ನು ತೋರಿಸಲು, ಅರ್ಹತೆ ಮತ್ತು ಪ್ರಯೋಜನಗಳನ್ನು ಸರಳವಾಗಿ ವಿವರಿಸಲು, ಹೋಲಿಕೆ ಮಾಡಲು ಹಾಗೂ ಅರ್ಜಿ ಹಂತಗಳು ಮತ್ತು ದಾಖಲೆಗಳನ್ನು ತಿಳಿಸಲು ನಾನು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. ಆಯ್ದ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಬಹುದು ಅಥವಾ ಬರೆಯಬಹುದು. ಸರ್ಕಾರಿ ಅರ್ಜಿಯನ್ನು ನಾನು ಸಲ್ಲಿಸುವುದಿಲ್ಲ; ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಸಲ್ಲಿಸಿ.',
    ta: 'உங்கள் நிலைக்கு ஏற்ற அரசு திட்டங்களைக் கண்டறியவும், உங்கள் சுயவிவரத்திற்குப் பொருந்தும் திட்டங்களைக் காட்டவும், தகுதி மற்றும் நன்மைகளை எளிமையாக விளக்கவும், ஒப்பிடவும், விண்ணப்பப் படிகள் மற்றும் ஆவணங்களைச் சொல்லவும் உதவுவேன். தேர்ந்தெடுத்த மொழியில் பேசலாம் அல்லது எழுதலாம். அரசு விண்ணப்பத்தை நான் சமர்ப்பிக்க மாட்டேன்; அதிகாரப்பூர்வ இணையதளத்தில் சமர்ப்பிக்கவும்.',
    te: 'మీ పరిస్థితికి సరిపోయే ప్రభుత్వ పథకాలను కనుగొనడం, మీ ప్రొఫైల్‌కు సరిపోయే పథకాలను చూపడం, అర్హతలు మరియు ప్రయోజనాలను సులభంగా వివరించడం, పోల్చడం, దరఖాస్తు దశలు మరియు పత్రాలు చెప్పడంలో సహాయం చేస్తాను. మీరు ఎంచుకున్న భాషలో మాట్లాడవచ్చు లేదా టైప్ చేయవచ్చు. ప్రభుత్వ దరఖాస్తును నేను సమర్పించను; అధికారిక పోర్టల్‌లో సమర్పించండి.',
    ml: 'നിങ്ങളുടെ സാഹചര്യത്തിന് അനുയോജ്യമായ സർക്കാർ പദ്ധതികൾ കണ്ടെത്താനും, പ്രൊഫൈലിന് ചേരുന്ന പദ്ധതികൾ കാണിക്കാനും, യോഗ്യതയും ആനുകൂല്യങ്ങളും ലളിതമായി വിശദീകരിക്കാനും, താരതമ്യം ചെയ്യാനും, അപേക്ഷാ ഘട്ടങ്ങളും രേഖകളും പറയാനും ഞാൻ സഹായിക്കും. തിരഞ്ഞെടുത്ത ഭാഷയിൽ സംസാരിക്കുകയോ എഴുതുകയോ ചെയ്യാം. സർക്കാർ അപേക്ഷ ഞാൻ സമർപ്പിക്കില്ല; ഔദ്യോഗിക പോർട്ടലിൽ സമർപ്പിക്കുക.',
    mr: 'तुमच्या परिस्थितीनुसार सरकारी योजना शोधणे, प्रोफाइलशी जुळणाऱ्या योजना दाखवणे, पात्रता व फायदे सोप्या भाषेत समजावणे, तुलना करणे आणि अर्जाच्या पायऱ्या व कागदपत्रे सांगणे यात मी मदत करतो. निवडलेल्या भाषेत बोला किंवा लिहा. सरकारी अर्ज मी जमा करत नाही; अधिकृत पोर्टलवर अर्ज करा.',
    gu: 'તમારી પરિસ્થિતિને અનુરૂપ સરકારી યોજનાઓ શોધવા, તમારી પ્રોફાઇલને મળતી યોજનાઓ બતાવવા, પાત્રતા અને લાભ સરળ રીતે સમજાવવા, સરખામણી કરવા અને અરજીના પગલાં તથા દસ્તાવેજો જણાવવામાં મદદ કરું છું. પસંદ કરેલી ભાષામાં બોલો અથવા લખો. સરકારી અરજી હું સબમિટ કરતો નથી; સત્તાવાર પોર્ટલ પર કરો.',
    bn: 'আপনার পরিস্থিতির উপযুক্ত সরকারি প্রকল্প খুঁজতে, আপনার প্রোফাইলের সঙ্গে মেলে এমন প্রকল্প দেখাতে, যোগ্যতা ও সুবিধা সহজ ভাষায় বুঝিয়ে বলতে, তুলনা করতে এবং আবেদনের ধাপ ও নথি জানাতে আমি সাহায্য করি। নির্বাচিত ভাষায় বলুন বা লিখুন। আমি সরকারি আবেদন জমা দিই না; সরকারি পোর্টালে জমা দিন।',
    pa: 'ਤੁਹਾਡੀ ਸਥਿਤੀ ਮੁਤਾਬਕ ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ ਲੱਭਣ, ਤੁਹਾਡੀ ਪ੍ਰੋਫ਼ਾਈਲ ਨਾਲ ਮੇਲ ਖਾਂਦੀਆਂ ਯੋਜਨਾਵਾਂ ਦਿਖਾਉਣ, ਯੋਗਤਾ ਅਤੇ ਲਾਭ ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਸਮਝਾਉਣ, ਤੁਲਨਾ ਕਰਨ ਅਤੇ ਅਰਜ਼ੀ ਦੇ ਕਦਮ ਤੇ ਦਸਤਾਵੇਜ਼ ਦੱਸਣ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹਾਂ। ਚੁਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲੋ ਜਾਂ ਲਿਖੋ। ਮੈਂ ਸਰਕਾਰੀ ਅਰਜ਼ੀ ਜਮ੍ਹਾਂ ਨਹੀਂ ਕਰਦਾ; ਸਰਕਾਰੀ ਪੋਰਟਲ ਵਰਤੋ।',
    ur: 'میں آپ کی صورتحال کے مطابق سرکاری اسکیمیں تلاش کرنے، آپ کے پروفائل سے ملتی اسکیمیں دکھانے، اہلیت اور فوائد آسان الفاظ میں سمجھانے، موازنہ کرنے اور درخواست کے مراحل و دستاویزات بتانے میں مدد کرتا ہوں۔ منتخب زبان میں بولیں یا لکھیں۔ میں سرکاری درخواست جمع نہیں کرتا؛ سرکاری پورٹل پر جمع کریں۔'
  };

  const collected: Scheme[] = [];
  const seen = new Set<string>();
  const pushUnique = (scheme?: Scheme | null) => {
    if (!scheme) return;
    const key = String(scheme._id || scheme.slug);
    if (seen.has(key)) return;
    seen.add(key);
    collected.push(scheme);
  };

  // A scheme the conversation is scoped to (e.g. "Explain this simpler" from
  // a Scheme Details page) always anchors the context, ahead of whatever
  // broader retrieval turns up.
  if (schemeId) {
    try {
      pushUnique(await getSchemeBySlugOrId(schemeId, language));
    } catch (err) {
      logger.warn({ err, schemeId }, 'Could not load the scoped scheme for the assistant');
    }
  }

  for (const id of (input.contextSchemeIds ?? []).slice(0, 5)) {
    try { pushUnique(await getSchemeBySlugOrId(id, language)); }
    catch { /* Ignore a stale or invalid reference and continue searching. */ }
  }

  // Scheme discovery for signed-in citizens must not depend on embeddings or
  // keyword overlap. Rank the local catalogue against their saved profile so
  // a natural-language request in any supported language still finds matches.
  if (intent === 'recommend' && userId) {
    try {
      const profile = await CitizenProfileModel.findOne({ userId }).lean();
      if (profile) {
        const catalogue = await SchemeModel.find({}).lean();
        const girlsRequest = /girls?|women|female|महिला|लड़क|பெண்கள்|మహిళ|ಹೆಣ್ಣು|സ്ത്രീ|महिला|સ્ત્રી|নারী|মেয়ে|ਲੜਕੀ|خواتین|لڑکی/i.test(message);
        const rankingProfile = girlsRequest ? { ...profile, gender: 'female' } : profile;
        rankSchemes(catalogue as Scheme[], rankingProfile as CitizenProfile).slice(0, MAX_CONTEXT_SCHEMES)
          .forEach((record) => pushUnique(record.scheme));
      }
    } catch (err) {
      logger.warn({ err, userId }, 'Profile-ranked scheme retrieval failed; trying regular retrieval');
    }
  }

  const girlsRequest = intent === 'recommend' && /girls?|women|female|महिला|लड़क|பெண்கள்|మహిళ|ಹೆಣ್ಣು|സ്ത్రీ|নারী|মেয়ে|ਲੜਕੀ|خواتین|لڑکی/i.test(message);
  if (!userId && girlsRequest) {
    try {
      const catalogue = await SchemeModel.find({}).lean() as Scheme[];
      const mentionedState = [...new Set(catalogue.map((scheme) => scheme.state).filter((state): state is string => Boolean(state)))]
        .find((state) => message.toLocaleLowerCase().includes(state.toLocaleLowerCase()));
      const candidates = mentionedState
        ? catalogue
        : catalogue.filter((scheme) => scheme.level === 'central');
      const girlsOnly = candidates.filter((scheme) =>
        scheme.eligibilityRules?.genderRestriction?.toLowerCase() === 'female' ||
        scheme.targetSegments?.some((segment) => segment.toLowerCase() === 'women') ||
        /girls?|women|female/i.test(`${scheme.name} ${scheme.shortDescription}`)
      );
      const guestProfile = { userId: 'guest', gender: 'female', ...(mentionedState ? { currentState: mentionedState } : {}) } as CitizenProfile;
      rankSchemes(girlsOnly.length ? girlsOnly : candidates, guestProfile).slice(0, MAX_CONTEXT_SCHEMES)
        .forEach((record) => pushUnique(record.scheme));
    } catch (err) {
      logger.warn({ err }, 'Could not rank public girls-scheme results');
    }
  }

  // Broad category requests should work without a profile, even when the
  // request is spoken in a local language and has little catalogue keyword
  // overlap. Put matching public segment records into context before free-text
  // retrieval so weak matches cannot crowd out the requested category.
  const discoverySegment = intent === 'recommend' ? publicDiscoverySegmentFor(searchMessage) : null;
  if (discoverySegment) {
    try {
      const schemes = await SchemeModel.find({
        targetSegments: discoverySegment,
        status: { $ne: 'closed' },
        dataReviewStatus: 'verified'
      }).limit(MAX_CONTEXT_SCHEMES).lean();
      (schemes as Scheme[]).forEach(pushUnique);
    } catch (err) {
      logger.warn({ err, segment: discoverySegment }, 'Public category fallback retrieval failed');
    }
  }

  try {
    const { schemes } = await searchSchemes({
      query: searchMessage,
      lang: language,
      userId,
      limit: MAX_CONTEXT_SCHEMES
    });
    schemes.forEach(pushUnique);
  } catch (err) {
    logger.error({ err }, 'Assistant retrieval failed; continuing with any scoped scheme only.');
  }

  const contextSchemes = collected.slice(0, MAX_CONTEXT_SCHEMES);
  const sourceSchemeIds = contextSchemes.map((s) => String(s._id));
  const sources: AssistantSourceRef[] = contextSchemes.map((s) => ({
    id: String(s._id),
    slug: s.slug,
    name: s.name
  }));

  // Profile-aware context: a citizen's own state/occupation/income makes
  // the assistant's phrasing more specific without letting it decide
  // eligibility (rule 2 in the system instruction stays absolute).
  let profileContext: string | null = null;
  if (userId) {
    try {
      const profile = await CitizenProfileModel.findOne({ userId }).lean();
      profileContext = buildProfileContext(profile);
    } catch (err) {
      logger.warn({ err, userId }, 'Could not load citizen profile for assistant context');
    }
  } else if (girlsRequest) {
    profileContext = 'The visitor asked for schemes for girls but has not shared a state. The retrieved list is limited to central schemes. Answer in the requested language and invite them to choose or share their state for state-specific schemes.';
  }

  let content: string;
  let noMatch = false;
  let explainability: AssistantExplainability | undefined;

  if (intent === 'features') {
    content = featuresByLanguage[languageKey] || featuresByLanguage.en;
  } else if (contextSchemes.length === 0) {
    // The empty-retrieval short-circuit: the model is not called at all, so
    // there is no way for this turn to end in an invented answer.
    noMatch = true;
    content = NO_MATCH_TEXT;
  } else if (intent === 'recommend') {
    // Retrieval is the source of truth for discovery. Avoid an LLM-generated
    // "no schemes found" sentence contradicting the very records we fetched.
    content = `I found ${contextSchemes.length} scheme records matching your request. Open a numbered result below to see its details.`;
  } else {
    const schemeContext = contextSchemes.map(formatSchemeForContext).join('\n\n---\n\n');
    const context = profileContext ? `${profileContext}\n\n${schemeContext}` : schemeContext;
    const systemInstruction = buildSystemInstruction(intent, language);
    const modelPrompt = discoverySegment
      ? `Find public ${discoverySegment.replace('_', ' ')} government schemes from the retrieved records. The citizen asked for category information, not a personal eligibility decision. Do not infer a location, identity, or other details from their speech transcript.`
      : searchMessage;

    // The cache key includes the full context (schemes + profile), not just
    // the raw message — two citizens asking the same words but grounded in
    // different retrieved schemes or different profiles must never share a
    // cached answer.
    const cacheKey = buildCacheKey([systemInstruction, searchMessage, context]);

    try {
      const result = await callAI({
        caller: 'assistant',
        promptVersion: ASSISTANT_PROMPT_VERSION,
        prompt: modelPrompt,
        context,
        systemInstruction,
        cacheKey,
        cacheTtlMs: RESPONSE_CACHE_TTL_MS
      });

      content = result.text?.trim() || NO_MATCH_TEXT;
      explainability = {
        provider: result.provider,
        model: result.model,
        promptVersion: result.promptVersion,
        retrievedChunks: contextSchemes.length,
        latencyMs: result.latencyMs,
        cacheHit: result.cacheHit,
        generatedAt: result.generatedAt
      };
    } catch (err) {
      logger.error({ err }, 'AI Gateway call failed for an assistant message');
      content = MODEL_UNAVAILABLE_TEXT;
    }
  }

  let conversationId: string | null = null;
  if (userId) {
    conversationId = await persistTurn({
      userId,
      conversationId: input.conversationId,
      language,
      userMessage: message,
      assistantContent: content,
      sourceSchemeIds,
      noMatch
    });
  }

  return { conversationId, content, sourceSchemeIds, sources, noMatch, intent, explainability };
}

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

async function persistTurn(opts: {
  userId: string;
  conversationId?: string;
  language: string;
  userMessage: string;
  assistantContent: string;
  sourceSchemeIds: string[];
  noMatch: boolean;
}): Promise<string> {
  const { userId, conversationId, language, userMessage, assistantContent, sourceSchemeIds, noMatch } = opts;

  const userMsg: ConversationMessage = { role: 'user', content: userMessage, timestamp: new Date() };
  const assistantMsg: ConversationMessage = {
    role: 'assistant',
    content: assistantContent,
    timestamp: new Date(),
    sourceSchemeIds,
    noMatch
  };

  if (conversationId && OBJECT_ID_RE.test(conversationId)) {
    const updated = await ConversationModel.findOneAndUpdate(
      { _id: conversationId, userId },
      { $push: { messages: { $each: [userMsg, assistantMsg] } }, $set: { language } },
      { new: true }
    ).lean();
    if (updated) return String(updated._id);
  }

  const created = await ConversationModel.create({
    userId,
    messages: [userMsg, assistantMsg],
    language
  });
  return String(created._id);
}

export interface ConversationSummary {
  _id: string;
  language: string;
  updatedAt: Date;
  messageCount: number;
  preview: string;
}

/** Summaries for the conversation list — most recently active first. */
export async function listConversations(userId: string, limit = 20): Promise<ConversationSummary[]> {
  const conversations = await ConversationModel.find({ userId })
    .sort({ updatedAt: -1 })
    .limit(Math.min(50, Math.max(1, limit)))
    .lean();

  return conversations.map((c: any) => ({
    _id: String(c._id),
    language: c.language,
    updatedAt: c.updatedAt,
    messageCount: c.messages?.length ?? 0,
    preview: (c.messages?.[c.messages.length - 1]?.content ?? '').slice(0, 140)
  }));
}

/** Full message history for one conversation — only ever the owner's. */
export async function getConversationById(userId: string, id: string) {
  if (!OBJECT_ID_RE.test(id)) return null;
  const conversation = await ConversationModel.findOne({ _id: id, userId }).lean();
  if (!conversation) return null;
  return {
    _id: String(conversation._id),
    language: conversation.language,
    updatedAt: (conversation as any).updatedAt,
    messages: conversation.messages
  };
}

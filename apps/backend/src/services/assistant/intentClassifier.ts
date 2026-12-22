/**
 * Deterministic intent classification for the AI Assistant.
 *
 * A keyword/pattern classifier rather than an LLM call, on purpose: it is
 * free, instant, and unit-testable, and its only job is to shape *how* the
 * retrieval query and system prompt are built — never to decide facts. Intent
 * never gates whether the assistant is allowed to answer; it only changes the
 * framing of the Gemini call in `conversationService.ts`.
 */

export type AssistantIntent =
  | 'recommend'
  | 'explain'
  | 'compare'
  | 'application_help'
  | 'features'
  | 'faq'
  | 'general';

interface IntentPattern {
  intent: AssistantIntent;
  patterns: RegExp[];
}

// Order matters: checked top to bottom, first match wins. More specific
// intents (compare, application_help) are checked before the broader
// recommend/explain buckets so "compare X and Y" doesn't fall into "explain".
const INTENT_PATTERNS: IntentPattern[] = [
  {
    intent: 'features',
    patterns: [/\bwhat can you do\b/i, /\bhow (?:all|else) can you help\b/i, /\bhow can you help\b/i, /\byour features\b/i, /\bhow does this (?:website|app) help\b/i, /आप क्या कर सकते|कैसे मदद|किस तरह.*मदद|मदद.*कर सकते|क्या-क्या मदद|तुम क्या कर सकते/, /ನೀವು ಏನು ಮಾಡಬಹುದು|ಹೇಗೆ ಸಹಾಯ/, /நீங்கள் என்ன செய்யலாம்|எப்படி உதவ/, /మీరు ఏమి చేయగలరు|ఎలా సహాయం/, /നിങ്ങൾക്ക് എന്ത് ചെയ്യാം|എങ്ങനെ സഹായ/, /तुम्ही काय करू शकता|कशी मदत/, /તમે શું કરી શકો|કેવી રીતે મદદ/, /আপনি কী করতে পারেন|কীভাবে সাহায্য/, /ਤੁਸੀਂ ਕੀ ਕਰ ਸਕਦੇ|ਕਿਵੇਂ ਮਦਦ/, /آپ کیا کر سکتے ہیں|کیسے مدد/]
  },
  {
    intent: 'compare',
    patterns: [
      /\bcompare\b/i,
      /\bdifference between\b/i,
      /\bwhich (?:is|one) (?:better|best)\b/i,
      /\bvs\.?\b/i,
      /\bया\b.*\bबेहतर\b/ // Hindi: "...or... better"
    ]
  },
  {
    intent: 'application_help',
    patterns: [
      /\bhow (?:do|can) i apply\b/i,
      /\bapplication form\b/i,
      /\bhow to fill\b/i,
      /\bwhat documents? (?:do i need|are required)\b/i,
      /\bapply\b/i,
      /\bhow (?:do|can) i (?:register|enroll)\b/i,
      /आवेदन/,
      /दस्तावेज़|पंजीकरण|कैसे आवेदन/,
      /ಅರ್ಜಿ ಹೇಗೆ|ನೋಂದಣಿ ಹೇಗೆ|ಅರ್ಜಿ/, /விண்ணப்பிப்பது எப்படி|பதிவு செய்வது எப்படி/, /దరఖాస్తు ఎలా|నమోదు ఎలా/, /എങ്ങനെ അപേക്ഷിക്കാം|രജിസ്റ്റർ ചെയ്യാം/, /अर्ज कसा|नोंदणी कशी/, /અરજી કેવી|નોંધણી કેવી/, /আবেদন কীভাবে|নিবন্ধন কীভাবে/, /ਅਰਜ਼ੀ ਕਿਵੇਂ|ਰਜਿਸਟਰ ਕਿਵੇਂ/, /درخواست کیسے|رجسٹر کیسے/
    ]
  },
  {
    intent: 'recommend',
    patterns: [
      /\bwhich schemes?\b/i,
      /\bwhat schemes?\b/i,
      /\bshow\b.*\bschemes?\b/i,
      /\bwhat are all\b.*\bschemes?\b/i,
      /\beligible\b/i,
      /\beducation(?:al)?\b/i,
      /\bam i eligible for\b/i,
      /\bschemes? for\b/i,
      /\bcan i (?:get|claim|apply for)\b/i,
      /\bsuggest\b/i,
      /\brecommend\b/i,
      /कौन\s*(?:सी|सी-)?\s*योजन/,
      /योजन|छात्रवृत्ति|शिष्यवृत्ती|યોજના|શિષ્યવૃત્તિ|প্রকল্প|বৃত্তি|ਯੋਜਨਾ|ਵਜ਼ੀਫ਼ਾ|ಯೋಜನೆ|ವಿದ್ಯಾರ್ಥಿವೇತನ|ತೋರಿಸು|ಕಾಣಿಸು|ಸ್ಕೀಮ್|ಶಿಕ್ಷಣ|ಎಜುಕೇಶನ್|திட்டம்|உதவித்தொகை|கல்வி|పథకం|స్కాలర్‌షిప్|విద్య|పథకాలు|పథకాలను|പദ്ധതി|സ്കോളർഷിപ്പ്|വിദ്യാഭ്യാസം|منصوبہ|وظیفہ|تعلیم|योजना|शिक्षा|योजनाएं|പദ്ധതികൾ|યોજનાઓ|યોજનાઓ|প্রকল্প|স্কিম|ਸਕੀਮ|ਯੋਜਨਾਵਾਂ/
    ]
  },
  {
    intent: 'explain',
    patterns: [
      /\bwhat does .* mean\b/i,
      /\bwhat is (?:a|an)?\b.*\bcertificate\b/i,
      /\bexplain\b/i,
      /\bmeaning of\b/i,
      /\bदा?क्या.*मतलब/,
      /समझाइए/
    ]
  },
  {
    intent: 'faq',
    patterns: [/\bwhy\b/i, /\bwhen\b/i, /\bhow long\b/i, /\bdeadline\b/i, /क्यों/, /कब/]
  }
];

/** Classifies a citizen's message into a coarse intent bucket. */
export function classifyIntent(message: string): AssistantIntent {
  const trimmed = (message || '').trim();
  if (!trimmed) return 'general';

  for (const { intent, patterns } of INTENT_PATTERNS) {
    if (patterns.some((p) => p.test(trimmed))) return intent;
  }

  return 'general';
}

/** Recognises education intent even when the user mixes English loanwords with an Indian language. */
export function isEducationRequest(message: string): boolean {
  return /education|educational|school|college|scholarship|student|study|tuition|கல்வி|படிப்பு|உதவித்தொகை|மாணவர்|ಶಿಕ್ಷಣ|ವಿದ್ಯಾರ್ಥಿವೇತನ|ವಿದ್ಯಾರ್ಥಿ|ಎಜುಕೇಶನ್|शिक्षा|पढ़ाई|छात्रवृत्ति|छात्र|विद्यार्थी|విద్య|చదువు|స్కాలర్.?షిప్|വിദ്യാഭ്യാസം|പഠനം|സ്കോളർഷിപ്പ്|शिक्षण|शिष्यवृत्ती|વિદ્યા|શિક્ષણ|স্কলারশিপ|শিক্ষা|ਪੜ੍ਹਾਈ|وَظِيفَہ|تعلیم/i.test(message);
}

/** Short, human-readable framing injected into the system prompt per intent. */
export function intentFraming(intent: AssistantIntent): string {
  switch (intent) {
    case 'recommend':
      return 'The citizen is looking for schemes related to a topic or for schemes matching their situation. Recommend only schemes present in the retrieved context. For a general topic request, describe the relevant schemes without requesting personal details or claiming personal eligibility. Only discuss which personal details match when the citizen has shared them and explicitly asks for a personal match.';
    case 'explain':
      return 'The citizen wants a term, rule, or scheme explained in plain language. Avoid bureaucratic wording; define any government term you have to use.';
    case 'compare':
      return 'The citizen wants two or more schemes compared. Use only the retrieved schemes, and structure the answer around concrete differences (benefit, eligibility, documents, deadline) rather than a vague preference.';
    case 'application_help':
      return 'The citizen wants to apply for or register in a scheme. Give ordered, simple steps using only the retrieved application fields and required documents. Include the official portal URL exactly as provided. If the record lacks a step, say so instead of inventing it. Do not claim the application has been submitted.';
    case 'features':
      return 'Answer what BharatAssist can do for the citizen. Describe only the supported features in plain language and in the requested language.';
    case 'faq':
      return 'Answer the general question using only the retrieved context.';
    default:
      return 'Answer helpfully using only the retrieved context.';
  }
}

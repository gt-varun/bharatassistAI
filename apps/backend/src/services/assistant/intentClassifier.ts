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

/** Correct a few high-frequency speech-recognition confusions before intent and catalogue search. */
export function normalizeAssistantQuery(message: string): string {
  return message.replace(/\b(?:sims?|scheem|skims?)\b/gi, 'schemes').replace(/\b(?:schemez|schemeses)\b/gi, 'schemes');
}

const PUBLIC_DISCOVERY_SEGMENTS: Array<{ segment: string; pattern: RegExp }> = [
  { segment: 'student', pattern: /education|school|college|student|scholarship|study|tuition|கல்வி|படிப்பு|உதவித்தொகை|மாணவர்|ಶಿಕ್ಷಣ|ವಿದ್ಯಾರ್ಥಿ|ಎಜುಕೇಶನ್|शिक्षा|पढ़ाई|छात्र|विद्यार्थी|విద్య|చదువు|വിദ്യാഭ്യാസം|പഠനം|શિક્ષણ|શિક્ષણ|শিক্ষা|পড়াশোনা|ਸਿੱਖਿਆ|تعلیم/i },
  { segment: 'farmer', pattern: /farmer|farming|agriculture|crop|irrigation|ಕೃಷಿ|ರೈತ|விவசாய|விவசாயி|రైతు|వ్యవసాయ|किसान|खेती|कृषि|کسان|زراعت|കർഷകൻ|കൃഷി|ખેડૂત|ખેતી|কৃষক|কৃষি|ਕਿਸਾਨ|ਖੇਤੀ/i },
  // Tamil ASR frequently renders பெண்கள் as பெங்கல்/பெண்கல், so keep those
  // common speech-recognition variants in the same public category.
  { segment: 'women', pattern: /women|woman|girl|महिला|பெண்கள்|பெண்கல்|பெங்கல்|பெண்|மகளிர்|ಮಹಿಳೆ|ಮಹಿಳೆಯರು|ಮಹಿಳಾ|మహిళ|మహిళలకు|స్త్రీ|സ്ത്രീകൾ|വനിത|મહિલા|নারী|মহিলা|ਔਰત|خواتین/i },
  { segment: 'senior_citizen', pattern: /senior|elderly|old age|pension|widow|முதியோர்|மூத்த குடிமக்கள்|ಹಿರಿಯ ನಾಗರಿಕ|ವೃದ್ಧಾಪ್ಯ|वरिष्ठ|बुजुर्ग|वृद्धावस्था|వృద్ధాప్య|മുതിർന്ന|વૃદ્ધ|বয়স্ক|ਬਜ਼ੁਰਗ|پنشن/i },
  { segment: 'msme', pattern: /msme|small business|micro.?enterprise|entrepreneur|business loan|startup|தொழில்|சிறு வணிகம்|ಸಣ್ಣ ಉದ್ಯಮ|ವ್ಯವಹಾರ|लघु उद्योग|व्यवसाय|उद्यम|వ్యాపార|చిన్న వ్యాపార|സംരംഭം|વ્યવસાય|ক্ষুদ্র ব্যবসা|ਛੋਟਾ ਕਾਰੋਬਾਰ/i },
  { segment: 'pwd', pattern: /disabilit|disabled|pwd| दिव्यांग|विकलांग|மாற்றுத்திறனாளி|மாற்றுத்திறன்|ಅಂಗವಿಕಲ|ವಿಕಲಚೇತನ|వికలాంగ|దివ్యాంగ|വൈകല്യം|અપંગ|દિવ્યાંગ|প্রতিবন্ধী|ਦਿਵਿਆਂਗ|معذور/i },
  { segment: 'jobseeker', pattern: /job|employment|unemploy|career|skill training|रोजगार|नौकरी|வேலைவாய்ப்பு|வேலை|ಉದ್ಯೋಗ|ಕೆಲಸ|ఉద్యోగం|வேலையில்லா|रोज़गार|തൊഴിൽ|નોકરી|কর্মসংস্থান|ਬੇਰੁਜ਼ਗਾਰ|روزگار/i },
  { segment: 'general', pattern: /housing|house|home|health|food|ration|utility|electricity|water|sanitation|ஆரோக்கிய|வீட்டு|வீடு|உணவு|வீட்டு வசதி|ಮನೆ|ಆರೋಗ್ಯ|ಆಹಾರ|घर|आवास|स्वास्थ्य|खाद्य|आवास|स्वास्थ्य|గృహ|ఆరోగ్య|ఆహారం|വീട്|ആരോഗ്യം|ઘર|આરોગ્ય|আবাসন|স্বাস্থ্য|ਘਰ|صحت/i }
];

// Additional native-script and common ASR spellings for every language the
// app offers. Keep this separate from the broad patterns above so new speech
// variants can be reviewed and added without weakening the category matches.
const PUBLIC_DISCOVERY_ALIASES: Record<string, string[]> = {
  student: ['শিক্ষার্থী', 'বৃত্তি', 'શિષ્યવૃત્તિ', 'વિદ્યાર્થી', 'शिष्यवृत्ती', 'विद्यार्थी', 'విద్యార్థి', 'స్కాలర్షిప్', 'വിദ്യാർത്ഥി', 'വിദ്യാർത്ഥി', 'പഠന', 'வித்யார்த்தி', 'படிப்பு', 'ವಿದ್ಯಾರ್ಥಿವೇತನ', 'ವಿದ್ಯಾರ್ಥಿ ವೇತನ', 'وظائف الطلاب', 'وظیفہ', 'وظائف تعلیمی'],
  farmer: ['ખેડૂતો', 'ખેડૂતોની', 'শস্য', 'চাষাবাদ', 'শ্রমিক কৃষক', 'शेतकरी', 'शेतकऱ', 'शेती', 'शेती योजना', 'రైతులకు', 'వ్యవసాయ', 'കർഷകർ', 'കൃഷി', 'விவசாயிகளுக்கு', 'விவசாய', 'ಕೃಷಿಕ', 'ਕਿਸਾਨਾਂ', 'ਕਿਸਾਨੀ', 'کاشتکار', 'کسانوں'],
  women: ['महिलाओं', 'महिलांसाठी', 'महिलांसाठी', 'பெண்கல்', 'பெங்கல்', 'பெண்களுக்கு', 'மகளிர்', 'ಮಹಿಳೆಯರಿಗೆ', 'మహిళలకు', 'સ્ત્રીઓ', 'મહિલાઓ', 'নারীদের', 'মহিলাদের', 'ਔਰਤਾਂ', 'ਮਹਿਲਾਵਾਂ', 'خواتین کے'],
  senior_citizen: ['ज्येष्ठ नागरिक', 'वृद्धांसाठी', 'वृद्ध', 'वृद्धा', 'पेंशन', 'विधवा', 'વૃદ્ધો', 'પેન્શન', 'বয়স্কদের', 'বিধবা', 'পেনশন', 'ముసలివారికి', 'వృద్ధులకు', 'పెన్షన్', 'ముసలివారి', 'മുതിർന്ന പൗരന്മാർ', 'മുതിർന്നവർക്ക്', 'പെൻഷൻ', 'முதியவர்களுக்கு', 'மூத்தோருக்கு', 'முதியோர்', 'பென்ஷன்', 'ಹಿರಿಯರಿಗೆ', 'ಪಿಂಚಣಿ', 'ਬਜ਼ੁਰਗਾਂ', 'ਬੁਢਾਪਾ', 'ਪੈਨਸ਼ਨ', 'بزرگ شہری', 'بیواؤں', 'پینشن'],
  msme: ['उद्योजक', 'व्यवसायासाठी', 'व्यवसाय योजना', 'ઉદ્યોગ', 'ઉદ્યોગસાહસિક', 'ব্যবসা', 'উদ্যোক্তা', 'వ్యాపారులకు', 'చిన్న పరిశ్రమ', 'സംരംഭകർ', 'ചെറുകിട സംരംഭം', 'தொழில் முனைவோர்', 'சிறு தொழில்', 'சிறு வணிகம்', 'ಸಣ್ಣ ವ್ಯಾಪಾರ', 'ಸಣ್ಣ ಉದ್ಯಮ', 'ਛੋਟੇ ਕਾਰੋਬਾਰ', 'کاروباری'],
  pwd: ['अपंगांसाठी', 'दिव्यांगांसाठी', 'વિકલાંગ', 'પ્રતિબંધિત', 'প্রতিবন্ধীদের', 'দিব্যাঙ্গ', 'వికలాంగులకు', 'వైకల్యం', 'ഭിന്നശേഷിക്കാർ', 'വികലാംഗർ', 'மாற்றுத்திறனாளிகளுக்கு', 'ஊனமுற்றோர்', 'ಅಂಗವಿಕಲರಿಗೆ', 'ਦਿਵਿਆਂਗਾਂ', 'معذور افراد'],
  jobseeker: ['रोजगाराच्या', 'नोकरीसाठी', 'કામદારો', 'રોજગાર', 'চাকরির', 'বেকারত্ব', 'ఉపాధి', 'ఉద్యోగాలు', 'തൊഴിലാളികൾ', 'തൊഴിൽ അവസരം', 'வேலை தேடுவோர்', 'வேலைக்கான', 'ಉದ್ಯೋಗಿಗಳಿಗೆ', 'வேலைவாய்ப்பு', 'ਰੁਜ਼ਗਾਰ', 'ਨੌਕਰੀ', 'ملازمت کے'],
  general: ['घरकुल', 'घरासाठी', 'आरोग्य', 'आवास', 'આવાસ', 'આરોગ્ય', 'મકાન', 'স্বাস্থ্যসেবা', 'আবাসনের', 'স্বাস্থ্য', 'ఇంటి', 'ఆరోగ్య', 'ఆహార భద్రత', 'വീടിനുള്ള', 'ആരോഗ്യ', 'ആഹാര', 'வீட்டுக்கான', 'வீடு', 'சுகாதாரம்', 'ಆರೋಗ್ಯ', 'ವಸತಿ', 'ਘਰਾਂ', 'ਸਿਹਤ', 'رہائش', 'صحت کی']
};

/** Category-level public scheme discovery without requiring a citizen profile. */
export function publicDiscoverySegmentFor(message: string): string | null {
  message = normalizeAssistantQuery(message);
  const detected = PUBLIC_DISCOVERY_SEGMENTS.find(({ pattern }) => pattern.test(message))?.segment;
  if (detected) return detected;
  return Object.entries(PUBLIC_DISCOVERY_ALIASES)
    .find(([, aliases]) => aliases.some((alias) => message.toLocaleLowerCase().includes(alias.toLocaleLowerCase())))?.[0] ?? null;
}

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
      /\bschemes?\b/i,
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
  const trimmed = normalizeAssistantQuery(message || '').trim();
  if (!trimmed) return 'general';

  // Category names can be spoken in a local language or mixed with English.
  // Treat a category plus a request for schemes/details as public discovery.
  const category = publicDiscoverySegmentFor(trimmed);
  const requestsDiscovery = /scheme|schemes|details|information|show|list|tell|find|need|want|give|ಯೋಜ|ಸ್ಕೀಮ್|திட்ட|ஸ்கீம்|தகவல்|காட்டு|வேண்டும்|योजना|बताइ|दिखा|चाहिए|पाहिजे|पथक|పథక|చూప|కావాలి|పథకం|പദ്ധതി|വേണം|യോജന|યોજના|સ્કીમ|આપો|જોઈએ|স্কিম|প্রকল্প|দেখান|চাই|ਸਕੀਮ|ਯੋਜਨਾ|ਦੱਸੋ|ਚਾਹੀਦਾ|منصوبہ|اسکیم|بتائیں|چاہیے/i.test(trimmed);
  if (category && requestsDiscovery) return 'recommend';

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

import { describe, it, expect } from 'vitest';
import { classifyIntent, intentFraming, isEducationRequest, normalizeAssistantQuery, publicDiscoverySegmentFor } from './intentClassifier.js';

describe('classifyIntent', () => {
  it('classifies a scheme-discovery question as recommend', () => {
    expect(classifyIntent('Which schemes am I eligible for as a farmer in Karnataka?')).toBe('recommend');
    expect(classifyIntent('What schemes exist for women starting a business?')).toBe('recommend');
    expect(classifyIntent('What are all the education schemes that I am eligible for?')).toBe('recommend');
    expect(classifyIntent('Display all educational schemes')).toBe('recommend');
    expect(classifyIntent('Give me all the sims related to Tamil Nadu')).toBe('recommend');
    expect(normalizeAssistantQuery('Give me sims related to Tamil Nadu')).toBe('Give me schemes related to Tamil Nadu');
  });

  it('classifies a term/definition question as explain', () => {
    expect(classifyIntent('What does domicile certificate mean?')).toBe('explain');
    expect(classifyIntent('Can you explain what an EWS certificate is?')).toBe('explain');
  });

  it('classifies a comparison question as compare', () => {
    expect(classifyIntent('Compare PM-KISAN and the state farmer subsidy')).toBe('compare');
    expect(classifyIntent('Which is better, scheme A vs scheme B?')).toBe('compare');
  });

  it('classifies a documents/process question as application_help', () => {
    expect(classifyIntent('What documents do I need to apply?')).toBe('application_help');
    expect(classifyIntent('How do I apply for this scholarship?')).toBe('application_help');
    expect(classifyIntent('How do I register for it?')).toBe('application_help');
  });

  it('recognizes questions about BharatAssist features in English and Hindi', () => {
    expect(classifyIntent('How all can you help me?')).toBe('features');
    expect(classifyIntent('आप मेरी किस तरह मदद कर सकते हैं?')).toBe('features');
  });

  it('checks compare before application_help when both could match', () => {
    // "compare" is checked ahead of "apply"/"application" in the pattern
    // order, so a message containing both reads as a comparison request.
    expect(classifyIntent('Compare how to apply for scheme A vs scheme B')).toBe('compare');
  });

  it('falls back to general for an empty or unmatched message', () => {
    expect(classifyIntent('')).toBe('general');
    expect(classifyIntent('   ')).toBe('general');
    expect(classifyIntent('hello there')).toBe('general');
  });

  it('recognises Hindi-language intent keywords', () => {
    expect(classifyIntent('कौन-सी योजना मेरे लिए उपयुक्त है?')).toBe('recommend');
    expect(classifyIntent('मैं मध्य प्रदेश की छात्रा हूँ। मुझे छात्रवृत्ति योजनाएँ बताइए।')).toBe('recommend');
    expect(classifyIntent('आवेदन के लिए कौन से दस्तावेज़ चाहिए?')).toBe('application_help');
  });

  it('recognises scheme requests in the supported Indian scripts', () => {
    expect(classifyIntent('ನನಗೆ ಯಾವ ಯೋಜನೆಗಳು ಸಿಗಬಹುದು?')).toBe('recommend');
    expect(classifyIntent('ನನಗೆ ಎಜುಕೇಶನ್ ಬಗ್ಗೆ ಸ್ಕೀಮ್ಸ್ ಬೇಕು')).toBe('recommend');
    expect(classifyIntent('मला शिष्यवृत्ती योजना सांगा')).toBe('recommend');
    expect(classifyIntent('எனக்கு கல்வி பற்றிய ஸ்கீமின் விவரங்கள் வேண்டும்')).toBe('recommend');
  });

  it('recognises education category requests in supported scripts and mixed-language speech', () => {
    expect(isEducationRequest('எனக்கு கல்வி பற்றிய ஸ்கீமின் விவரங்கள் வேண்டும்')).toBe(true);
    expect(isEducationRequest('ನನಗೆ ಎಜುಕೇಶನ್ ಬಗ್ಗೆ ಸ್ಕೀಮ್ಸ್ ಬೇಕು')).toBe(true);
    expect(isEducationRequest('मुझे पढ़ाई की योजनाएँ बताइए')).toBe(true);
    expect(isEducationRequest('எனக்கு விவசாய திட்டங்கள் வேண்டும்')).toBe(false);
  });

  it('treats public requests across scheme categories as discovery, without making them eligibility checks', () => {
    expect(classifyIntent('Show me agriculture schemes')).toBe('recommend');
    expect(classifyIntent('எனக்கு விவசாய திட்டங்கள் வேண்டும்')).toBe('recommend');
    expect(classifyIntent('Tell me about old age pension schemes')).toBe('recommend');
    expect(classifyIntent('I need housing scheme details')).toBe('recommend');
    expect(classifyIntent('எனக்கு பெங்கல் க்கு உதவி செய்யுமாறு உள்ள ஸ்கீம்')).toBe('recommend');
    expect(publicDiscoverySegmentFor('Show me agriculture schemes')).toBe('farmer');
    expect(publicDiscoverySegmentFor('Tell me about old age pension schemes')).toBe('senior_citizen');
    expect(publicDiscoverySegmentFor('I need housing scheme details')).toBe('general');
    expect(publicDiscoverySegmentFor('எனக்கு பெங்கல் க்கு உதவி செய்யுமாறு உள்ள ஸ்கீம்')).toBe('women');
  });

  it('recognises category discovery in every supported app language', () => {
    const examples: Array<[string, string]> = [
      ['Show women schemes', 'women'],
      ['किसानों के लिए योजना बताइए', 'farmer'],
      ['ಮಹಿಳೆಯರಿಗೆ ಯೋಜನೆಗಳು ಬೇಕು', 'women'],
      ['எனக்கு பெங்கல் க்கு உதவி செய்யுமாறு உள்ள ஸ்கீம்', 'women'],
      ['వృద్ధులకు పథకం కావాలి', 'senior_citizen'],
      ['പഠന പദ്ധതികൾ വേണം', 'student'],
      ['शेतकरी योजनेची माहिती', 'farmer'],
      ['મહિલાઓ માટે યોજનાઓ આપો', 'women'],
      ['কৃষি প্রকল্প দেখান', 'farmer'],
      ['ਨੌਕਰੀ ਸਕੀਮ ਦੱਸੋ', 'jobseeker'],
      ['معذور افراد کے لیے اسکیم چاہیے', 'pwd']
    ];

    for (const [message, segment] of examples) {
      expect(publicDiscoverySegmentFor(message), message).toBe(segment);
      expect(classifyIntent(message), message).toBe('recommend');
    }
  });
});

describe('intentFraming', () => {
  it('returns a distinct, non-empty framing string per intent', () => {
    const intents = ['recommend', 'explain', 'compare', 'application_help', 'features', 'faq', 'general'] as const;
    const framings = intents.map(intentFraming);
    framings.forEach((f) => expect(f.length).toBeGreaterThan(0));
    expect(new Set(framings).size).toBe(framings.length);
  });
});

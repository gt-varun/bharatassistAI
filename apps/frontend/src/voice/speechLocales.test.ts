import { describe, expect, it } from 'vitest';
import { detectAutomaticSpeechLanguage, speechLocale } from './speechLocales';

describe('automatic speech language selection', () => {
  it('chooses the first browser language supported by the app', () => {
    expect(detectAutomaticSpeechLanguage(['fr-FR', 'kn-IN', 'en-US'])).toBe('kn');
  });

  it('uses the selected app language when browser preferences are unsupported', () => {
    expect(detectAutomaticSpeechLanguage(['fr-FR'], 'ta-IN')).toBe('ta');
  });

  it('falls back to Indian English when no supported language is available', () => {
    expect(detectAutomaticSpeechLanguage(['fr-FR'], 'unknown')).toBe('en');
  });

  it('maps supported language codes to speech-engine locales', () => {
    expect(speechLocale('kn')).toBe('kn-IN');
  });
});

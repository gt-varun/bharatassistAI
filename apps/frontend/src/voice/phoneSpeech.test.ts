import { describe, expect, it } from 'vitest';
import { SPEECH_LOCALES } from './speechLocales';
import { spokenPhone } from './phoneSpeech';

describe('spoken mobile numbers', () => {
  it.each(Object.entries(SPEECH_LOCALES))('names ten distinct digits in %s', (language, locale) => {
    const words = spokenPhone('78901 23456', locale).split(', ');
    expect(new Set(words).size).toBe(10);
    expect(words.every(word => !!word && !/\p{N}/u.test(word))).toBe(true);
    if (language !== 'en') expect(words.join('')).not.toMatch(/[a-z]/i);
  });

  it('keeps country codes, repeated digits and zeros in order', () => {
    expect(spokenPhone('+91 70000-12345', 'en')).toBe(
      'nine, one, seven, zero, zero, zero, zero, one, two, three, four, five'
    );
  });
});

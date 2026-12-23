import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPEECH_SILENCE_DEBOUNCE_MS } from './recognition';

class FakeSpeechRecognition {
  static current?: FakeSpeechRecognition;
  onend?: () => void;
  onspeechend?: () => void;
  onresult?: (event: unknown) => void;
  onerror?: (event: unknown) => void;
  lang = '';
  interimResults = false;
  continuous = false;
  maxAlternatives = 1;

  constructor() {
    FakeSpeechRecognition.current = this;
  }

  start() {
    this.onresult?.({
      resultIndex: 0,
      results: [{ 0: { transcript: 'எனக்கு education பற்றிய schemes வேண்டும்' }, isFinal: true }]
    });
    this.onspeechend?.();
  }

  stop() {
    this.onend?.();
  }
}

describe('voice turn silence handling', () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition;
    FakeSpeechRecognition.current = undefined;
  });

  it('submits the captured utterance after two seconds of silence', async () => {
    vi.useFakeTimers();
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRecognition;
    const { listen } = await import('./recognition');

    const session = await listen({ language: 'ta' });
    let settled = false;
    void session.result.then(() => { settled = true; });
    expect(FakeSpeechRecognition.current).toBeDefined();
    await vi.advanceTimersByTimeAsync(SPEECH_SILENCE_DEBOUNCE_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(session.result).resolves.toContain('education');
    expect(settled).toBe(true);
  });
});

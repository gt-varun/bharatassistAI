import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import '../i18n/config';
import { useVoiceInput } from './useVoiceInput';
import { SPEECH_SILENCE_DEBOUNCE_MS } from './recognition';

class IdleSpeechRecognition {
  static current?: IdleSpeechRecognition;
  static starts = 0;
  onend?: () => void;
  onspeechstart?: () => void;
  onresult?: (event: unknown) => void;

  constructor() {
    IdleSpeechRecognition.current = this;
  }

  start() {
    IdleSpeechRecognition.starts += 1;
  }

  stop() {
    this.onend?.();
  }
}

describe('useVoiceInput automatic listening', () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition;
    IdleSpeechRecognition.current = undefined;
    IdleSpeechRecognition.starts = 0;
  });

  it('starts automatically, becomes idle after 15 seconds without speech, and can be tapped again', async () => {
    vi.useFakeTimers();
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = IdleSpeechRecognition;
    const { result } = renderHook(() => useVoiceInput({
      onResult: vi.fn(),
      continuousConversation: true,
      autoStart: true,
      idleTimeoutMs: 15_000
    }));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.state).toBe('listening');
    expect(IdleSpeechRecognition.starts).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
      await Promise.resolve();
    });
    expect(result.current.state).toBe('idle');
    expect(IdleSpeechRecognition.starts).toBe(1);

    await act(async () => {
      result.current.toggle();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.state).toBe('listening');
    expect(IdleSpeechRecognition.starts).toBe(2);
  });

  it('extends the 15-second listening window while speech activity continues', async () => {
    vi.useFakeTimers();
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = IdleSpeechRecognition;
    const { result } = renderHook(() => useVoiceInput({
      onResult: vi.fn(),
      continuousConversation: true,
      autoStart: true,
      idleTimeoutMs: 15_000
    }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
      IdleSpeechRecognition.current?.onspeechstart?.();
      await vi.advanceTimersByTimeAsync(14_999);
    });
    expect(result.current.state).toBe('listening');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
      await Promise.resolve();
    });
    expect(result.current.state).toBe('idle');
  });

  it('discards the old session during a retry prompt and accepts the next answer', async () => {
    vi.useFakeTimers();
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = IdleSpeechRecognition;
    const onResult = vi.fn();
    const { result, rerender } = renderHook(({ ready }) => useVoiceInput({
      onResult, continuousConversation: true, autoStart: ready
    }), { initialProps: { ready: true } });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const old = IdleSpeechRecognition.current!;
    rerender({ ready: false });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.state).toBe('idle');
    rerender({ ready: true });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(IdleSpeechRecognition.current).not.toBe(old);
    await act(async () => {
      IdleSpeechRecognition.current?.onresult?.({ resultIndex: 0,
        results: [{ 0: { transcript: '123456' }, isFinal: true }] });
      await vi.advanceTimersByTimeAsync(SPEECH_SILENCE_DEBOUNCE_MS);
    });
    expect(onResult).toHaveBeenCalledOnce();
    expect(onResult).toHaveBeenCalledWith('123456');
  });

  it('waits for the spoken answer to finish before reopening the microphone', async () => {
    vi.useFakeTimers();
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = IdleSpeechRecognition;
    let finishAnswer: (() => void) | undefined;
    const onResult = vi.fn(() => new Promise<void>((resolve) => { finishAnswer = resolve; }));
    const { result, rerender } = renderHook(
      ({ autoStart }: { autoStart: boolean }) => useVoiceInput({
        onResult,
        continuousConversation: true,
        autoStart,
        idleTimeoutMs: 15_000
      }),
      { initialProps: { autoStart: true } }
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      IdleSpeechRecognition.current?.onresult?.({
        resultIndex: 0,
        results: [{ 0: { transcript: 'ನನಗೆ education schemes ಬೇಕು' }, isFinal: true }]
      });
      await vi.advanceTimersByTimeAsync(SPEECH_SILENCE_DEBOUNCE_MS);
      await Promise.resolve();
    });
    expect(onResult).toHaveBeenCalledOnce();
    expect(IdleSpeechRecognition.starts).toBe(1);

    rerender({ autoStart: false });
    await act(async () => {
      finishAnswer?.();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(IdleSpeechRecognition.starts).toBe(1);

    rerender({ autoStart: true });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(IdleSpeechRecognition.starts).toBe(2);
  });
});

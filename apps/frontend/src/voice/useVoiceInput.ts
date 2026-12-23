import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stopSpeaking } from './synthesis';
import {
  detectRecognitionMode,
  listen,
  MicrophoneDeniedError,
  type ListenSession,
  type RecognitionMode
} from './recognition';

export type VoiceState = 'idle' | 'listening' | 'processing' | 'error';

interface UseVoiceInputOptions {
  /** Called with the final transcript. Not called for an empty result. */
  onResult: (text: string) => void | Promise<void>;
  onPartial?: (text: string) => void;
  /** Keep the same voice conversation active across AI turns. */
  continuousConversation?: boolean;
  /** Start listening automatically after the surface has finished speaking. */
  autoStart?: boolean;
  /** Stop an armed session after this long without recognised speech. */
  idleTimeoutMs?: number;
  /** Override recognition language for one surface, such as initial selection. */
  recognitionLanguage?: string;
}

/**
 * Microphone state for one control.
 *
 * The component using this only has to render four states and call
 * `toggle()`; which of the three recognition layers is doing the work, and
 * whether this device has any of them, is decided here.
 */
export function useVoiceInput({ onResult, onPartial, recognitionLanguage, continuousConversation = false, autoStart = false, idleTimeoutMs = 15_000 }: UseVoiceInputOptions) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<VoiceState>('idle');
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<RecognitionMode | null>(null);
  const sessionRef = useRef<ListenSession | null>(null);
  const handlers = useRef({ onResult, onPartial });
  handlers.current = { onResult, onPartial };
  const generation = useRef(0);
  const inFlight = useRef(false);
  const [completedTurns, setCompletedTurns] = useState(0);
  const mountedRef = useRef(true);
  const conversationActiveRef = useRef(false);
  const autoStartRef = useRef(autoStart);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleDeadlineRef = useRef<number | null>(null);
  const timedOutForSilenceRef = useRef(false);
  const previousAutoStartRef = useRef(false);
  autoStartRef.current = autoStart;

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = null;
  }, []);

  const armIdleTimer = useCallback((resetWindow = false) => {
    if (idleTimeoutMs <= 0) return;
    if (resetWindow || idleDeadlineRef.current === null) {
      idleDeadlineRef.current = Date.now() + idleTimeoutMs;
    }
    clearIdleTimer();
    const remaining = Math.max(0, idleDeadlineRef.current - Date.now());
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      timedOutForSilenceRef.current = true;
      conversationActiveRef.current = false;
      idleDeadlineRef.current = null;
      sessionRef.current?.stop();
      sessionRef.current = null;
      setPartial('');
      setState('idle');
    }, remaining);
  }, [clearIdleTimer, idleTimeoutMs]);

  useEffect(() => {
    mountedRef.current = true;
    // Ask once, on mount, so the control can hide itself rather than
    // failing when it is pressed.
    void detectRecognitionMode().then((detected) => {
      if (mountedRef.current) setMode(detected);
    });
    return () => {
      mountedRef.current = false;
      generation.current++;
      inFlight.current = false;
      previousAutoStartRef.current = false;
      conversationActiveRef.current = false;
      clearIdleTimer();
      idleDeadlineRef.current = null;
      sessionRef.current?.stop();
    };
  }, [clearIdleTimer]);

  const stop = useCallback(() => {
    generation.current++;
    inFlight.current = false;
    conversationActiveRef.current = false;
    clearIdleTimer();
    idleDeadlineRef.current = null;
    sessionRef.current?.stop();
    sessionRef.current = null;
    setState('idle');
  }, [clearIdleTimer]);

  const start = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const turn = ++generation.current;
    const current = () => mountedRef.current && generation.current === turn;
    setError('');
    setPartial('');
    timedOutForSilenceRef.current = false;
    clearIdleTimer();
    setState('processing');

    try {
      const session = await listen({
        language: recognitionLanguage ?? i18n.language,
        fallbackLanguage: i18n.language,
        onSpeechActivity: () => current() && armIdleTimer(true),
        onPartial: (text) => {
          if (!current()) return;
          setPartial(text);
          handlers.current.onPartial?.(text);
          if (text.trim() && idleTimeoutMs > 0) {
            armIdleTimer(true);
          }
        },
        onProcessing: () => {
          if (!current()) return;
          // Recording has ended. Upload time is not user silence.
          clearIdleTimer();
          setState('processing');
        }
      });
      if (!current()) {
        session.stop();
        return;
      }
      sessionRef.current = session;
      setState('listening');
      armIdleTimer();

      const text = await session.result;
      if (!current()) return;
      sessionRef.current = null;

      if (timedOutForSilenceRef.current) {
        setPartial('');
        onPartial?.('');
        setState('idle');
        return;
      }

      setPartial('');
      if (text) {
        clearIdleTimer();
        idleDeadlineRef.current = null;
        setState(continuousConversation ? 'processing' : 'idle');
        await handlers.current.onResult(text);
        if (current() && continuousConversation) {
          setState('idle');
          setCompletedTurns(count => count + 1);
        }
      } else {
        onPartial?.('');
        if (continuousConversation && conversationActiveRef.current && autoStartRef.current) {
          // Empty turns are common in noisy rooms. Keep the conversation
          // open and ready instead of making a non-reader tap again.
          setCompletedTurns(count => count + 1);
        } else {
          clearIdleTimer();
          idleDeadlineRef.current = null;
          setState('error');
          setError(t('voice.notHeard'));
        }
      }
    } catch (err) {
      if (!current()) return;
      onPartial?.('');
      sessionRef.current = null;
      conversationActiveRef.current = false;
      clearIdleTimer();
      idleDeadlineRef.current = null;
      if (!mountedRef.current) return;
      setState('error');
      setError(err instanceof MicrophoneDeniedError ? t('voice.micDenied') : t('voice.notHeard'));
    } finally {
      if (current()) inFlight.current = false;
    }
  }, [armIdleTimer, clearIdleTimer, continuousConversation, i18n.language, idleTimeoutMs, onPartial, onResult, recognitionLanguage, t]);

  // Restart only after React has committed the parent's next prompt. A direct
  // restart inside onResult can open the old microphone over the new question.
  const previousTurns = useRef(0);
  useEffect(() => {
    // A new prompt pauses the previous turn, including a recogniser that is
    // still starting. Late results must never answer the next question.
    if (!autoStart && previousAutoStartRef.current && continuousConversation) stop();
    const becameReady = autoStart && !previousAutoStartRef.current;
    const resume = completedTurns !== previousTurns.current && conversationActiveRef.current && autoStart;
    previousTurns.current = completedTurns;
    previousAutoStartRef.current = autoStart;
    if ((!becameReady && !resume) || !continuousConversation || !mountedRef.current) return;
    conversationActiveRef.current = true;
    void start();
  }, [autoStart, continuousConversation, start, completedTurns, stop]);

  const toggle = useCallback(() => {
    if (continuousConversation && conversationActiveRef.current && state !== 'idle') {
      stop();
      setState('idle');
    } else if (state === 'listening') {
      stop();
    } else if (state !== 'processing') {
      void stopSpeaking();
      conversationActiveRef.current = continuousConversation;
      void start();
    }
  }, [continuousConversation, state, start, stop]);

  return {
    /** null while still being determined; 'none' means: render no microphone. */
    mode,
    supported: mode !== null && mode !== 'none',
    state,
    partial,
    error,
    toggle,
    stop
  };
}

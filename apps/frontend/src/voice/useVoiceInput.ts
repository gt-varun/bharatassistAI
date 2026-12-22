import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
export function useVoiceInput({ onResult, recognitionLanguage, continuousConversation = false, autoStart = false, idleTimeoutMs = 15_000 }: UseVoiceInputOptions) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<VoiceState>('idle');
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<RecognitionMode | null>(null);
  const sessionRef = useRef<ListenSession | null>(null);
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
      conversationActiveRef.current = false;
      clearIdleTimer();
      idleDeadlineRef.current = null;
      sessionRef.current?.stop();
    };
  }, [clearIdleTimer]);

  const stop = useCallback(() => {
    conversationActiveRef.current = false;
    clearIdleTimer();
    idleDeadlineRef.current = null;
    sessionRef.current?.stop();
  }, [clearIdleTimer]);

  const start = useCallback(async () => {
    setError('');
    setPartial('');
    timedOutForSilenceRef.current = false;
    clearIdleTimer();
    setState('listening');

    try {
      const session = await listen({
        language: recognitionLanguage ?? i18n.language,
        fallbackLanguage: i18n.language,
        onSpeechActivity: () => armIdleTimer(true),
        onPartial: (text) => {
          if (!mountedRef.current) return;
          setPartial(text);
          if (text.trim() && idleTimeoutMs > 0) {
            armIdleTimer(true);
          }
        },
        onProcessing: () => mountedRef.current && setState('processing')
      });
      sessionRef.current = session;
      armIdleTimer();

      const text = await session.result;
      sessionRef.current = null;
      if (!mountedRef.current) return;

      if (timedOutForSilenceRef.current) {
        setPartial('');
        setState('idle');
        return;
      }

      setPartial('');
      if (text) {
        clearIdleTimer();
        idleDeadlineRef.current = null;
        setState(continuousConversation ? 'processing' : 'idle');
        await onResult(text);
        if (mountedRef.current && continuousConversation && conversationActiveRef.current && autoStartRef.current) {
          void start();
        }
      } else {
        if (continuousConversation && conversationActiveRef.current && autoStartRef.current) {
          // Empty turns are common in noisy rooms. Keep the conversation
          // open and ready instead of making a non-reader tap again.
          void start();
        } else {
          clearIdleTimer();
          idleDeadlineRef.current = null;
          setState('error');
          setError(t('voice.notHeard'));
        }
      }
    } catch (err) {
      sessionRef.current = null;
      conversationActiveRef.current = false;
      clearIdleTimer();
      idleDeadlineRef.current = null;
      if (!mountedRef.current) return;
      setState('error');
      setError(err instanceof MicrophoneDeniedError ? t('voice.micDenied') : t('voice.notHeard'));
    }
  }, [armIdleTimer, clearIdleTimer, continuousConversation, i18n.language, idleTimeoutMs, onResult, recognitionLanguage, t]);

  useEffect(() => {
    const becameReady = autoStart && !previousAutoStartRef.current;
    previousAutoStartRef.current = autoStart;
    if (!becameReady || !continuousConversation || !mountedRef.current || timedOutForSilenceRef.current) return;
    conversationActiveRef.current = true;
    void start();
  }, [autoStart, continuousConversation, start]);

  const toggle = useCallback(() => {
    if (continuousConversation && conversationActiveRef.current) {
      stop();
      setState('idle');
    } else if (state === 'listening') {
      stop();
    } else if (state !== 'processing') {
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

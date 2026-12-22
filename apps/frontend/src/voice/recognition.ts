import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { apiClient } from '../api/client';
import { isNative } from '../native/platform';
import { detectAutomaticSpeechLanguage, speechLocale, whisperLanguage } from './speechLocales';

/**
 * Speech to text, in three layers.
 *
 * A citizen who cannot read still has to be able to answer "which state do
 * you live in?", so this has to work on the widest possible set of devices —
 * and no single technique covers them. In descending order of preference:
 *
 *   1. `native`  — the operating system recogniser, via the Capacitor plugin.
 *                  It may run locally or use a platform speech service,
 *                  depending on the device and its settings. Always preferred.
 *   2. `web`     — the Web Speech API. Chrome and Edge on the desktop, and
 *                  Safari. Absent from Android's WebView and from Firefox.
 *   3. `server`  — record with MediaRecorder and send the clip to the API,
 *                  which passes it to Whisper. Works anywhere a microphone
 *                  and a connection exist, and is the only option inside an
 *                  Android WebView. Costs a request, so it goes last.
 *
 * Callers never choose: they ask `detectRecognitionMode()` whether *any*
 * layer is available and then call `listen()`. If the answer is `none`, the
 * microphone button is not rendered at all — a dead control is worse than
 * no control.
 */

export type RecognitionMode = 'native' | 'web' | 'server' | 'none';

/** Speech is submitted after this much uninterrupted silence. */
export const SPEECH_SILENCE_DEBOUNCE_MS = 1000;

export class MicrophoneDeniedError extends Error {
  constructor() {
    super('Microphone permission was refused.');
    this.name = 'MicrophoneDeniedError';
  }
}

type SpeechRecognitionCtor = new () => any;

const webSpeechCtor = (): SpeechRecognitionCtor | undefined =>
  (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

let serverCapable: boolean | null = null;

/** Whether the API has a transcription provider configured. Asked once. */
async function serverTranscriptionAvailable(): Promise<boolean> {
  if (serverCapable !== null) return serverCapable;
  try {
    const res = await apiClient.get('/voice/capabilities');
    serverCapable = Boolean(res.data?.data?.transcription);
  } catch {
    serverCapable = false;
  }
  return serverCapable;
}

const canRecord = (): boolean =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Which layer this device can actually use. Called before showing a mic.
 */
export async function detectRecognitionMode(): Promise<RecognitionMode> {
  if (isNative()) {
    try {
      const { available } = await SpeechRecognition.available();
      if (available) return 'native';
    } catch {
      /* Plugin missing or unsupported OS version — fall through. */
    }
  }

  if (webSpeechCtor()) return 'web';

  if (canRecord() && (await serverTranscriptionAvailable())) return 'server';

  return 'none';
}

export interface ListenOptions {
  /** App language code (`hi`, `kn`…). */
  language: string;
  /** Used on local recognizers when the initial language is not yet known. */
  fallbackLanguage?: string;
  /** Called with words as they are recognised, where the layer supports it. */
  onPartial?: (text: string) => void;
  /** Called while the microphone detects speech, including before transcription. */
  onSpeechActivity?: () => void;
  /** Called once recording stops and the text is being worked out. */
  onProcessing?: () => void;
}

export interface ListenSession {
  /** Resolves with the final transcript — empty string if nothing was heard. */
  result: Promise<string>;
  /** Stop early and settle with whatever has been heard so far. */
  stop: () => void;
}

/* ------------------------------------------------------------------ *
 * 1. Native
 * ------------------------------------------------------------------ */

async function listenNative({ language, onPartial, onSpeechActivity }: ListenOptions): Promise<ListenSession> {
  const permission = await SpeechRecognition.checkPermissions();
  if (permission.speechRecognition !== 'granted') {
    const asked = await SpeechRecognition.requestPermissions();
    if (asked.speechRecognition !== 'granted') throw new MicrophoneDeniedError();
  }

  let settle: (text: string) => void;
  const result = new Promise<string>((resolve) => {
    settle = resolve;
  });

  let latest = '';
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  const listener = await SpeechRecognition.addListener('partialResults', (data: any) => {
    const text = data?.matches?.[0] ?? '';
    if (text) {
      latest = text;
      onSpeechActivity?.();
      onPartial?.(text);
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => void finish(), SPEECH_SILENCE_DEBOUNCE_MS);
    }
  });

  const finish = async () => {
    if (settled) return;
    settled = true;
    if (silenceTimer) clearTimeout(silenceTimer);
    await listener.remove().catch(() => undefined);
    settle(latest.trim());
  };

  const finishAfterSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => void finish(), SPEECH_SILENCE_DEBOUNCE_MS);
  };

  void SpeechRecognition.start({
    language: speechLocale(language),
    maxResults: 1,
    partialResults: true,
    // The system dialog would cover our own question, and it is not
    // translated into the language the citizen is reading in.
    popup: false
  })
    .then((res: any) => {
      const finalText = res?.matches?.[0];
      if (finalText) latest = finalText;
      finishAfterSilence();
    })
    .catch(() => finishAfterSilence());

  return {
    result,
    stop: () => {
      void SpeechRecognition.stop().catch(() => undefined);
      void finish();
    }
  };
}

/* ------------------------------------------------------------------ *
 * 2. Web Speech API
 * ------------------------------------------------------------------ */

function listenWeb({ language, onPartial, onSpeechActivity }: ListenOptions): ListenSession {
  const Ctor = webSpeechCtor()!;
  const recogniser = new Ctor();
  recogniser.lang = speechLocale(language);
  recogniser.interimResults = true;
  // Keep the session alive through natural pauses in a person's story.
  // The citizen ends it with the same mic button when finished.
  recogniser.continuous = true;
  recogniser.maxAlternatives = 1;

  let finalTranscript = '';
  let interimTranscript = '';
  let latest = '';
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let settle: (text: string) => void;
  let fail: (error: Error) => void;
  const result = new Promise<string>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });

  recogniser.onresult = (event: any) => {
    if (silenceTimer) clearTimeout(silenceTimer);
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = String(result?.[0]?.transcript ?? '').trim();
      if (!text) continue;
      if (result.isFinal) {
        finalTranscript = `${finalTranscript} ${text}`.trim();
        interimTranscript = '';
      } else {
        interimTranscript = text;
      }
    }
    latest = `${finalTranscript} ${interimTranscript}`.trim();
    if (latest) {
      onPartial?.(latest);
      // `onspeechend` is not reliably emitted by Chromium when continuous
      // recognition is enabled. Resetting here means every transcript update
      // extends the silence window, and a quiet second finalizes the turn.
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        try { recogniser.stop(); } catch { /* Engine may have stopped itself. */ }
      }, SPEECH_SILENCE_DEBOUNCE_MS);
    }
  };
  recogniser.onspeechstart = () => {
    onSpeechActivity?.();
    if (silenceTimer) clearTimeout(silenceTimer);
  };
  recogniser.onspeechend = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    // Keep natural pauses inside a sentence, then submit after one full
    // second of silence so the speaker can finish a thought.
    silenceTimer = setTimeout(() => recogniser.stop(), SPEECH_SILENCE_DEBOUNCE_MS);
  };
  recogniser.onerror = (event: any) => {
    if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
      try { recogniser.stop(); } catch { /* Some engines already stopped. */ }
      fail(new MicrophoneDeniedError());
      return;
    }
    // "no-speech" and friends are ordinary outcomes, not failures.
    // Explicitly close the engine: several Chromium builds fire `error`
    // without a following `end`, leaving the next tap stuck in InvalidState.
    try { recogniser.stop(); } catch { /* Some engines already stopped. */ }
    settle(latest.trim());
  };
  recogniser.onend = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    settle(latest.trim());
  };

  recogniser.start();

  return { result, stop: () => recogniser.stop() };
}

/* ------------------------------------------------------------------ *
 * 3. Server (Whisper)
 * ------------------------------------------------------------------ */

async function listenServer({ language, onProcessing, onSpeechActivity }: ListenOptions): Promise<ListenSession> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new MicrophoneDeniedError();
  }

  // Let the browser pick a container it can actually produce; Whisper reads
  // all of these, and Safari differs from Chrome here.
  const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(
    (type) => MediaRecorder.isTypeSupported?.(type)
  );

  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: BlobPart[] = [];
  let silencePoll: ReturnType<typeof setInterval> | undefined;
  let audioContext: AudioContext | undefined;
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };

  const result = new Promise<string>((resolve) => {
    recorder.onstop = async () => {
      if (silencePoll) clearInterval(silencePoll);
      stream.getTracks().forEach((track) => track.stop());
      if (audioContext && audioContext.state !== 'closed') {
        void audioContext.close().catch(() => undefined);
      }
      onProcessing?.();

      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size === 0) return resolve('');

      try {
        const res = await apiClient.post('/voice/transcribe', blob, {
          headers: { 'Content-Type': blob.type },
          params: language === 'auto' ? {} : { lang: whisperLanguage(language) }
        });
        resolve((res.data?.data?.text ?? '').trim());
      } catch {
        // A failed transcription is "I did not catch that", not a crash.
        resolve('');
      }
    };
  });

  recorder.start();

  // MediaRecorder has no speech boundary events. Measure the live input so
  // this fallback can finish after one second of quiet, once speech has begun.
  // If Web Audio is unavailable, the stop button remains available.
  if (window.AudioContext) {
    try {
      audioContext = new window.AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      audioContext.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let speechStarted = false;
      let lastSpeechAt = 0;
      silencePoll = setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) {
          const amplitude = (sample - 128) / 128;
          energy += amplitude * amplitude;
        }
        const rms = Math.sqrt(energy / samples.length);
        if (rms > 0.025) {
          speechStarted = true;
          lastSpeechAt = performance.now();
          onSpeechActivity?.();
        } else if (speechStarted && performance.now() - lastSpeechAt >= SPEECH_SILENCE_DEBOUNCE_MS && recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, 100);
    } catch {
      // Keep manual stop available if Web Audio is blocked or unsupported.
    }
  }

  return {
    result,
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop();
    }
  };
}

/* ------------------------------------------------------------------ */

/**
 * Start listening using the best layer this device has.
 *
 * Throws `MicrophoneDeniedError` when permission is refused — the only
 * failure worth telling the citizen about, because it is the only one they
 * can do something about.
 */
export async function listen(options: ListenOptions): Promise<ListenSession> {
  // The first onboarding answer has no selected language yet. If server
  // transcription is configured, let Whisper identify the spoken language.
  if (options.language === 'auto' && canRecord() && (await serverTranscriptionAvailable())) {
    return listenServer(options);
  }

  if (options.language === 'auto') {
    options = {
      ...options,
      language: detectAutomaticSpeechLanguage(undefined, options.fallbackLanguage ?? 'en')
    };
  }

  const mode = await detectRecognitionMode();

  switch (mode) {
    case 'native':
      return listenNative(options);
    case 'web':
      return listenWeb(options);
    case 'server':
      return listenServer(options);
    default:
      throw new Error('Speech recognition is not available on this device.');
  }
}

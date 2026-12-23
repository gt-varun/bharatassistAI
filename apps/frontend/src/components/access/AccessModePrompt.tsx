import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Keyboard, Mic } from 'lucide-react';
import { getAvailableLanguages } from '../../i18n/config';
import { cn } from '../../lib/utils';
import { MicButton, SpeakButton, useSpeak } from '../../voice';
import { getInteractionMode, onInteractionModeRequested, setInteractionMode, type InteractionMode } from '../../access/interactionMode';
import { useOptionalAuth } from '../../auth/AuthContext';

type PromptStage = 'language' | 'mode' | null;
const ACCESS_SETUP_KEY = 'bharatassist_access_setup_completed';

function markAccessSetupComplete(): void {
  try {
    localStorage.setItem(ACCESS_SETUP_KEY, '1');
  } catch {
    // Routing still works when storage is unavailable for this session.
  }
}

export const AccessModePrompt: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const { say, stop } = useSpeak();
  const [stage, setStage] = useState<PromptStage>(() => getInteractionMode() ? null : 'language');
  const firstSetup = useRef(localStorage.getItem(ACCESS_SETUP_KEY) !== '1');
  const languages = getAvailableLanguages();

  useEffect(() => onInteractionModeRequested(() => setStage('mode')), []);

  // Older builds stored the chosen mode but did not continue into profile
  // setup. Resume that interrupted first-visit journey once after upgrade.
  useEffect(() => {
    if (!getInteractionMode() || !firstSetup.current) return;
    firstSetup.current = false;
    markAccessSetupComplete();
    navigate(auth?.isAuthenticated ? '/dashboard' : '/login', {
      state: { from: '/dashboard' },
      replace: true
    });
  }, [auth?.isAuthenticated, navigate]);

  useEffect(() => {
    if (getInteractionMode() === 'typing') return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (stage === 'language') void say(t('onboarding.languageQuestion'));
      if (stage === 'mode') void say(t('onboarding.interactionQuestion'));
    });
    return () => { cancelled = true; };
  }, [stage, i18n.language, say, t]);

  const chooseMode = useCallback((mode: InteractionMode) => {
    if (mode === 'typing') stop();
    setInteractionMode(mode);
    setStage(null);
    if (firstSetup.current) {
      firstSetup.current = false;
      markAccessSetupComplete();
      navigate(auth?.isAuthenticated ? '/dashboard' : '/login', {
        state: { from: '/dashboard' }
      });
    }
  }, [auth?.isAuthenticated, navigate, stop]);

  const selectLanguage = useCallback((spoken: string) => {
    const transcript = spoken.toLocaleLowerCase(i18n.language);
    const language = languages.find((item) =>
      [item.name, item.nativeName, item.code].some((label) => transcript.includes(label.toLocaleLowerCase(i18n.language)))
    );
    if (!language) return;
    void i18n.changeLanguage(language.code);
    setStage('mode');
  }, [i18n, languages]);

  const selectModeFromSpeech = useCallback((spoken: string) => {
    const transcript = spoken.toLocaleLowerCase(i18n.language);
    if (transcript.includes(t('onboarding.voiceMode').toLocaleLowerCase(i18n.language)) || /\b(voice|speak|speaking)\b/i.test(transcript)) {
      chooseMode('voice');
    } else if (transcript.includes(t('onboarding.typingMode').toLocaleLowerCase(i18n.language)) || /\b(type|typing|text)\b/i.test(transcript)) {
      chooseMode('typing');
    }
  }, [chooseMode, i18n.language, t]);

  if (!stage) return null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/70 p-3 sm:p-6" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="access-mode-title"
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-rule bg-paper p-5 shadow-focus sm:p-7"
      >
        <h1 id="access-mode-title" className="font-display text-2xl font-bold text-ink">
          {stage === 'language' ? t('onboarding.languageQuestion') : t('onboarding.interactionQuestion')}
        </h1>
        <p className="mt-2 text-ink-2">
          {stage === 'language' ? t('onboarding.aiDesc') : t('onboarding.aiSubtitle')}
        </p>

        {stage === 'language' ? (
          <>
            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {languages.map((language) => (
                <div key={language.code} className="flex items-center gap-2 rounded-xl border border-rule-strong bg-surface p-2">
                  <button
                    type="button"
                    onClick={() => {
                      void i18n.changeLanguage(language.code);
                      setStage('mode');
                    }}
                    className="flex min-h-12 flex-1 flex-col items-start justify-center px-2 text-left"
                  >
                    <span className="font-display text-lg font-bold text-ink">{language.nativeName}</span>
                    <span className="font-mono text-micro text-ink-3">{language.name}</span>
                  </button>
                  <SpeakButton text={language.nativeName} language={language.code} />
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-center">
              <MicButton size="lg" showTranscript showPrivacyNotice forceEnabled recognitionLanguage="auto" onResult={selectLanguage} />
            </div>
          </>
        ) : (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {([
                { mode: 'voice' as const, label: t('onboarding.voiceMode'), Icon: Mic },
                { mode: 'typing' as const, label: t('onboarding.typingMode'), Icon: Keyboard }
              ]).map(({ mode, label, Icon }) => (
                <div key={mode} className={cn('flex items-center gap-2 rounded-xl border border-rule-strong bg-surface p-3')}>
                  <button type="button" onClick={() => chooseMode(mode)} className="flex min-h-14 flex-1 items-center gap-3 text-left">
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-sanction/10 text-sanction"><Icon className="h-5 w-5" /></span>
                    <span className="font-display text-lg font-semibold text-ink">{label}</span>
                  </button>
                  <SpeakButton text={label} />
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-center">
              <MicButton size="lg" showTranscript showPrivacyNotice forceEnabled onResult={selectModeFromSpeech} />
            </div>
          </>
        )}
      </section>
    </div>
  );
};

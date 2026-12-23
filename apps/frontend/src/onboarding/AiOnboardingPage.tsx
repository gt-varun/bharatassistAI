import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  HelpCircle,
  PhoneCall,
  Volume2,
  VolumeX,
  Sparkles,
  Building2,
  Users,
  Edit2,
  RotateCcw
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { LanguageSelector } from '../components/ui/LanguageSelector';
import { apiClient } from '../api/client';
import { useOptionalAuth } from '../auth/AuthContext';
import { getAvailableLanguages } from '../i18n/config';
import { STATES } from '../lib/taxonomy';
import { cn } from '../lib/utils';
import { MicButton, SpeakButton, useSpeak } from '../voice';
import {
  matchSpokenChoice,
  matchSpokenState,
  parseSpokenAgeOrBirthYear,
  type Choice,
  type OnboardingStep
} from './questions';
import { useOnboarding } from './useOnboarding';
import { useLiveTranslation } from '../translation';
import { getInteractionMode, setInteractionMode as storeInteractionMode } from '../access/interactionMode';

interface PendingConfirmation {
  stepId: string;
  fieldLabel: string;
  rawValue: string | number;
  displayValue: string;
}

export const AiOnboardingPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const auth = useOptionalAuth();
  const location = useLocation();

  const startingMode = getInteractionMode();
  const {
    steps,
    step,
    index,
    total,
    isLast,
    setAnswer,
    back,
    next,
    goToStep,
    view,
    leave,
    answered,
    applyExtractedProfile,
    save,
    profileDraft
  } = useOnboarding(startingMode ? 2 : 0);

  // Mode and conversational states
  const showSummary = view === 'review';
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [extractingStory, setExtractingStory] = useState(false);
  const [inputError, setInputError] = useState(false);
  const [simplifiedExplanation, setSimplifiedExplanation] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(startingMode !== 'typing');
  const [interactionMode, setInteractionMode] = useState<'voice' | 'typing' | null>(startingMode);
  const [listeningKey, setListeningKey] = useState<string | null>(null);
  const voiceListeningReady = listeningKey === location.key;
  const setVoiceListeningReady = (ready: boolean) => setListeningKey(ready ? location.key : null);
  const voicePromptTokenRef = useRef(0);

  const { say, speaking: isSpeaking, stop } = useSpeak();
  const { texts: localizedStates } = useLiveTranslation(STATES, {
    context: 'Indian state and union territory names',
    enabled: step?.id === 'state'
  });

  const languages = useMemo(getAvailableLanguages, []);

  const speakThenListen = useCallback((text: string) => {
    if (interactionMode !== 'voice') return;
    const token = ++voicePromptTokenRef.current;
    setVoiceListeningReady(false);
    void say(text).then(
      () => { if (voicePromptTokenRef.current === token) setVoiceListeningReady(true); },
      () => { if (voicePromptTokenRef.current === token) setVoiceListeningReady(true); }
    );
  }, [interactionMode, say, location.key]);

  /** Choice labels in current language */
  const labelFor = useCallback(
    (choice: Choice) => (choice.labelKey ? t(choice.labelKey) : (choice.label ?? choice.value)),
    [t]
  );

  const labelMap = useMemo(() => {
    const map: Record<string, string> = {};
    step?.choices?.forEach((choice) => {
      map[choice.value] = labelFor(choice);
    });
    return map;
  }, [step, labelFor]);

  const questionText = step ? t(step.questionKey) : '';
  const noteText = step?.noteKey ? t(step.noteKey) : '';

  // Restore the answer on Back, Forward and Edit. Never carry a confirmation
  // or a speech error from another question into the current one.
  useEffect(() => {
    setPendingConfirmation(null);
    setSimplifiedExplanation(null);
    setInputError(false);
    setShowHelpModal(false);
    setTextInput(step.kind === 'choice' ? '' : String(answered ?? ''));
    document.documentElement.scrollTop = 0;
  }, [location.key]);

  // Read question aloud when step changes if autoSpeak is enabled
  useEffect(() => {
    if (showSummary || pendingConfirmation || !questionText) return;
    if (autoSpeakEnabled) {
      if (interactionMode === 'voice') speakThenListen(questionText);
      else say(questionText);
    } else if (interactionMode === 'voice') {
      setVoiceListeningReady(true);
    }
  }, [index, questionText, autoSpeakEnabled, interactionMode, showSummary, pendingConfirmation, say, speakThenListen]);

  /** Formats a raw value into a human-readable display string */
  const formatDisplayValue = useCallback(
    (stepDef: OnboardingStep, val: string | number): string => {
      if (stepDef.id === 'language') {
        const lang = languages.find((l) => l.code === val);
        return lang ? `${lang.nativeName} (${lang.name})` : String(val);
      }
      if (stepDef.id === 'age') {
        return `${val} ${t('onboarding.agePlaceholder') || 'years'}`;
      }
      if (stepDef.choices) {
        const match = stepDef.choices.find((c) => c.value === val);
        if (match) return labelFor(match);
      }
      return String(val);
    },
    [languages, labelFor, t]
  );

  const summarySpeech = useMemo(() => {
    const details = steps
      .filter((item) => item.field && profileDraft[item.field] !== undefined && profileDraft[item.field] !== '')
      .map((item) => `${t(item.questionKey)}: ${formatDisplayValue(item, profileDraft[item.field!] as string | number)}`);
    return [t('onboarding.summaryTitle'), ...details, t('onboarding.voiceSummaryPrompt')].join('. ');
  }, [steps, profileDraft, t, formatDisplayValue]);

  // Read the captured profile back and invite a spoken save or correction.
  useEffect(() => {
    if (!showSummary) return;
    if (autoSpeakEnabled) {
      if (interactionMode === 'voice') speakThenListen(summarySpeech);
      else say(summarySpeech);
    } else if (interactionMode === 'voice') {
      setVoiceListeningReady(true);
    }
  }, [autoSpeakEnabled, interactionMode, showSummary, summarySpeech, say, speakThenListen]);

  /** Prompts confirmation for an extracted or chosen value */
  const promptConfirmation = (val: string | number) => {
    if (!step) return;

    if (step.id === 'language') {
      // Language switches immediately
      i18n.changeLanguage(String(val));
      if (auth?.isAuthenticated) {
        void apiClient.patch('/profile/settings', { preferredLanguage: String(val) }).catch(() => undefined);
      }
      setAnswer('language', val);
      next();
      return;
    }

    const fieldLabel = t(step.questionKey);
    const displayVal = formatDisplayValue(step, val);

    setPendingConfirmation({
      stepId: step.id,
      fieldLabel,
      rawValue: val,
      displayValue: displayVal
    });

    if (autoSpeakEnabled) {
      const confirmPrompt = t('onboarding.aiUnderstoodPrompt', {
        field: fieldLabel,
        value: displayVal
      });
      if (interactionMode === 'voice') speakThenListen(confirmPrompt);
      else say(confirmPrompt);
    }
  };

  /** Confirms the pending value and moves to the next question */
  const confirmPendingValue = () => {
    if (!pendingConfirmation || !step) return;
    if (interactionMode === 'voice') setVoiceListeningReady(false);
    const confirmedStepId = pendingConfirmation.stepId;
    setAnswer(pendingConfirmation.stepId, pendingConfirmation.rawValue);
    setPendingConfirmation(null);

    if (confirmedStepId === 'interactionMode') {
      const selectedMode = String(pendingConfirmation.rawValue) as 'voice' | 'typing';
      setInteractionMode(selectedMode);
      storeInteractionMode(selectedMode);
      setAutoSpeakEnabled(selectedMode === 'voice');
    }

    if (view === 'edit') back();
    else if (isLast || view === 'stateOnly') goToStep(index, 'review');
    else next();
  };

  /** Rejects the pending value and allows re-answering */
  const rejectPendingValue = () => {
    if (interactionMode === 'voice') setVoiceListeningReady(false);
    if (pendingConfirmation && step.kind !== 'choice') {
      setTextInput(String(pendingConfirmation.rawValue));
    }
    setPendingConfirmation(null);
  };

  /** Direct button selection (choice questions) */
  const handleSelectChoice = (val: string) => {
    promptConfirmation(val);
  };

  /** Voice input handler with smart derivation */
  const handleVoiceInput = (spoken: string) => {
    if (!step) return;

    if (step.id === 'language') {
      const heard = spoken.toLowerCase();
      const matched = languages.find(
        (l) =>
          heard.includes(l.name.toLowerCase()) ||
          heard.includes(l.nativeName.toLowerCase()) ||
          heard.includes(l.code.toLowerCase())
      );
      if (matched) {
        i18n.changeLanguage(matched.code);
        if (auth?.isAuthenticated) {
          void apiClient.patch('/profile/settings', { preferredLanguage: matched.code }).catch(() => undefined);
        }
        setAnswer('language', matched.code);
        next();
      } else if (spoken.trim()) {
        setInputError(true);
      }
      return;
    }

    if (step.id === 'state') {
      const stateChoices = STATES.map((value) => ({ value, label: value }));
      const stateLabels = Object.fromEntries(
        STATES.map((value, index) => [value, localizedStates[index] || value])
      );
      const matchedState =
        matchSpokenChoice(spoken, stateChoices, stateLabels) || matchSpokenState(spoken);
      if (matchedState) {
        promptConfirmation(matchedState);
      } else {
        setInputError(true);
      }
      return;
    }

    if (step.id === 'age') {
      const parsed = parseSpokenAgeOrBirthYear(spoken, i18n.language);
      if (parsed !== null) {
        promptConfirmation(parsed.age);
      } else {
        setInputError(true);
      }
      return;
    }

    if (step.choices) {
      const matched = matchSpokenChoice(spoken, step.choices, labelMap);
      if (matched) {
        promptConfirmation(matched);
      } else {
        setInputError(true);
      }
      return;
    }

    // Default text/name
    if (spoken.trim()) {
      promptConfirmation(spoken.trim());
    }
  };

  /** Spoken confirmation keeps the review step usable without reading. */
  const handleConfirmationVoice = (spoken: string) => {
    const answer = spoken.toLocaleLowerCase(i18n.language).normalize('NFKC').trim();
    const yesWords = [
      'हाँ', 'हां', 'ठीक', 'सही', 'ಹೌದು',
      'ಸರಿ', 'ஆம்', 'சரி', 'అవును', 'సరే', 'അതെ', 'ശരി', 'होय', 'बरोबर', 'હા', 'હ্যাঁ', 'ঠিক',
      'ਹਾਂ', 'ٹھیک'
    ];
    const noWords = [
      'नहीं', 'नही', 'गलत', 'ಬೇಡ', 'ಇಲ್ಲ', 'வேண்டாம்', 'இல்லை',
      'కాదు', 'వద్దు', 'ഇല്ല', 'വേണ്ട', 'नाही', 'ચોક્કસ નહીં', 'ના', 'নাহ', 'না', 'ਨਹੀਂ', 'نہیں'
    ];

    const negative = /\b(no|change|wrong|not correct)\b/iu.test(answer) || noWords.some((word) => answer.includes(word));
    const affirmative = /\b(yes|yeah|correct|confirm|okay|ok)\b/iu.test(answer) || yesWords.some((word) => answer.includes(word));

    if (negative) {
      rejectPendingValue();
    } else if (affirmative) {
      confirmPendingValue();
    } else {
      if (interactionMode === 'voice') speakThenListen(t('onboarding.confirmQuestion'));
      else say(t('onboarding.confirmQuestion'));
    }
  };

  const handleTextSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = textInput.trim();
    if (!value) return;
    if (step.id === 'state') {
      const exact = filteredStates.find(({ label, value: state }) =>
        [label, state].some(name => name.toLocaleLowerCase() === value.toLocaleLowerCase())
      );
      const match = exact ?? (filteredStates.length === 1 ? filteredStates[0] : undefined);
      if (match) promptConfirmation(match.value);
      else setInputError(true);
    } else if (step.kind === 'number') {
      const parsed = parseSpokenAgeOrBirthYear(value, i18n.language);
      if (parsed) promptConfirmation(parsed.age);
      else setInputError(true);
    } else {
      promptConfirmation(value);
    }
  };

  /** Only the final review accepts a spoken correction to multiple fields. */
  const extractStory = async (spokenStory: string) => {
    if (extractingStory) return;
    setInputError(false);
    setExtractingStory(true);
    try {
      const response = await apiClient.post('/profile/extract-story', {
        story: spokenStory.trim(),
        language: i18n.language
      });
      const extracted = response.data?.data?.profile;
      if (!extracted || typeof extracted !== 'object') throw new Error('Profile was not returned');
      applyExtractedProfile(extracted);
    } catch {
      setInputError(true);
      speakThenListen(t('onboarding.storyError'));
    } finally {
      setExtractingStory(false);
    }
  };

  /** Provide simpler rephrased explanation */
  const handleExplainSimpler = () => {
    if (!step) return;
    let simpleText = '';
    switch (step.id) {
      case 'state':
        simpleText = t('onboarding.simpleState');
        break;
      case 'age':
        simpleText = t('onboarding.simpleAge');
        break;
      case 'occupation':
        simpleText = t('onboarding.simpleOccupation');
        break;
      case 'income':
        simpleText = t('onboarding.simpleIncome');
        break;
      case 'category':
        simpleText = t('onboarding.simpleCategory');
        break;
      default:
        simpleText = noteText || t('onboarding.simpleFallback');
    }
    setSimplifiedExplanation(simpleText);
    if (autoSpeakEnabled) {
      say(simpleText);
    }
  };

  /** Final save and transition */
  const handleFinalSave = async () => {
    if (interactionMode === 'voice') setVoiceListeningReady(false);
    try {
      await save.mutateAsync();
      leave();
    } catch {
      /* Handled by mutation error state */
    }
  };

  /** Save or revise the review using a short spoken answer or another story. */
  const handleSummaryVoice = (spoken: string) => {
    if (interactionMode === 'voice') setVoiceListeningReady(false);
    const answer = spoken.toLocaleLowerCase(i18n.language).normalize('NFKC');
    const affirmative = /\b(yes|yeah|yep|correct|save|confirm|okay|ok)\b|हाँ|हां|ठीक|सही|बचाएं|पुष्टि|ಹೌದು|ಸರಿ|ಉಳಿಸಿ|ஆம்|சரி|சேமி|అవును|సరే|దాచు|അതെ|ശരി|സംരക്ഷി|होय|बरोबर|जतन|હા|સાચું|સાચવો|হ্যাঁ|ঠিক|সংরক্ষণ|ਹਾਂ|ਠੀਕ|ਸੁਰੱਖਿਅਤ|ہاں|ٹھیک|محفوظ/iu.test(answer);
    if (affirmative) {
      void handleFinalSave();
      return;
    }
    if (spoken.trim().length >= 8) {
      // A correction can be spoken as a fresh story; extracted facts merge
      // over the visible draft and are read back for confirmation again.
      void extractStory(spoken);
      return;
    }
    if (interactionMode === 'voice') speakThenListen(t('onboarding.voiceSummaryRetry'));
    else say(t('onboarding.voiceSummaryRetry'));
  };

  const handleSkipAll = () => {
    if (profileDraft.currentState) goToStep(index, 'review');
    else goToStep(steps.findIndex(item => item.id === 'state'), 'stateOnly');
  };

  // Filtered states for state picker
  const filteredStates = useMemo(() => {
    const q = textInput.trim().toLowerCase();
    return STATES.flatMap((value, index) => {
      const label = localizedStates[index] || value;
      return value.toLowerCase().includes(q) || label.toLowerCase().includes(q)
        ? [{ value, label }]
        : [];
    });
  }, [textInput, localizedStates]);

  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-paper">
      {/* Header Bar */}
      <header className="sticky top-0 z-20 border-b border-rule bg-paper/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={back} disabled={save.isPending}
            aria-label={t('common.back')} className="px-2 text-ink-2 hover:text-ink">
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            <span className="hidden sm:inline">{t('common.back')}</span>
          </Button>
          <span className="min-w-0 flex-1 text-sm font-semibold text-sanction sm:text-center sm:text-base">
            {t('onboarding.aiTitle')}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <LanguageSelector variant="compact" className="w-auto max-w-28 px-2 sm:max-w-40" />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (autoSpeakEnabled && isSpeaking) stop();
                setAutoSpeakEnabled(!autoSpeakEnabled);
              }}
              title={autoSpeakEnabled ? t('onboarding.muteSpeech') : t('onboarding.enableSpeech')}
              aria-label={autoSpeakEnabled ? t('onboarding.muteSpeech') : t('onboarding.enableSpeech')}
              className="text-ink-2 hover:text-ink"
            >
              {autoSpeakEnabled ? (
                <Volume2 className="h-4 w-4 text-sanction" />
              ) : (
                <VolumeX className="h-4 w-4 text-ink-4" />
              )}
            </Button>

          </div>
        </div>
      </header>

      {/* Main Conversation Container */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-7 lg:p-8">
        {/* Progress indicator */}
        {!showSummary && (
          <div className="mb-6">
            <div className="flex items-center justify-between text-sm text-ink-3">
              <span>
                {t('onboarding.stepOf', { current: index + 1, total })}
              </span>
              <span>{Math.round(((index + 1) / total) * 100)}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-rule">
              <div
                className="h-full bg-sanction transition-all duration-300"
                style={{ width: `${((index + 1) / total) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* -------------------- Conversation Area -------------------- */}
        {!showSummary ? (
          <div className="space-y-4 [overflow-wrap:anywhere]">
            {/* AI Message Bubble */}
            <div className="flex items-start gap-3">
              <div className="hidden h-8 w-8 shrink-0 sm:grid place-items-center rounded-full bg-sanction text-white shadow-card">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 rounded-2xl sm:rounded-tl-none border border-rule bg-surface p-5 shadow-card sm:p-6">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-[1.25rem] font-semibold leading-snug text-ink sm:text-[1.375rem]">
                    {questionText}
                  </h2>
                  <SpeakButton text={questionText} />
                </div>

                {noteText && (
                  <p className="mt-2 text-base leading-relaxed text-ink-2">
                    {noteText}
                  </p>
                )}

                {step?.id === 'age' && (
                  <p className="mt-2 text-sm text-ink-3">
                    {t('onboarding.birthYearHint')}
                  </p>
                )}

                {/* Simplified explanation card */}
                {simplifiedExplanation && (
                  <div className="mt-3 rounded-lg border border-sanction-edge bg-sanction-tint p-3 text-[0.875rem] text-sanction">
                    <p className="font-medium">{t('onboarding.simpleExplanation')}</p>
                    <p className="mt-1 text-ink">{simplifiedExplanation}</p>
                  </div>
                )}

                {/* Action buttons inside question */}
                <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-rule/50">
                  <button
                    type="button"
                    onClick={handleExplainSimpler}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-sanction underline-offset-4 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('onboarding.rephraseSimpler')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(true)}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink"
                  >
                    <HelpCircle className="h-3 w-3" />
                    {t('onboarding.needHelp')}
                  </button>
                </div>
              </div>
            </div>

            {/* Confirmation Interstitial State */}
            {pendingConfirmation && (
              <div className="rounded-xl border-2 border-sanction bg-sanction-tint/50 p-5 shadow-card animate-in fade-in slide-in-from-bottom-2">
                <div className="flex items-start gap-3">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sanction text-white">
                    <Check className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[1rem] font-semibold text-ink">
                      {t('onboarding.aiUnderstoodPrompt', {
                        field: pendingConfirmation.fieldLabel,
                        value: pendingConfirmation.displayValue
                      })}
                    </p>
                    {interactionMode !== 'typing' && (
                      <div className="mt-3">
                        <MicButton
                          size="lg"
                          showTranscript
                          continuousConversation={interactionMode === 'voice'}
                          autoStart={interactionMode === 'voice' && voiceListeningReady}
                          idleTimeoutMs={15_000}
                          onResult={handleConfirmationVoice}
                        />
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-3">
                      <Button
                        type="button"
                        onClick={confirmPendingValue}
                        className="h-auto min-h-11 max-w-full whitespace-normal py-2 bg-sanction text-white hover:bg-sanction/90"
                      >
                        <Check className="mr-1.5 h-4 w-4" />
                        {t('onboarding.confirmYes')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={rejectPendingValue}
                        className="h-auto min-h-11 max-w-full whitespace-normal py-2 border-rule-strong text-ink hover:bg-rule/30"
                      >
                        <RotateCcw className="mr-1.5 h-4 w-4" />
                        {t('onboarding.confirmChange')}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* -------------------- Interactive Input Modes -------------------- */}
            {!pendingConfirmation && step && (
              <div className="space-y-4 pt-2">
                {/* 1. Categorical / Choice Options */}
                {step.kind === 'choice' && step.choices && (
                  <div
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    {step.choices.map((choice) => {
                      const Icon = choice.icon;
                      const label = labelFor(choice);
                      return (
                        <div
                          key={choice.value}
                          className={cn('flex min-w-0 items-center gap-2 rounded-xl border bg-surface p-2 hover:border-sanction hover:bg-sanction-tint',
                            answered === choice.value ? 'border-sanction bg-sanction-tint' : 'border-rule-strong')}
                        >
                          <button type="button" aria-pressed={answered === choice.value} onClick={() => handleSelectChoice(choice.value)} className="flex min-h-12 flex-1 items-center gap-3 p-1.5 text-left active:scale-[0.99]">
                            {Icon ? (
                              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sanction/10 text-sanction"><Icon className="h-5 w-5" /></div>
                            ) : (
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-rule-strong text-xs font-bold text-ink-3">•</span>
                            )}
                          <span className="font-display text-base font-semibold text-ink">{label}</span>
                          </button>
                          {step.id === 'interactionMode' && <SpeakButton text={label} />}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 2. Language Choice */}
                {step.kind === 'language' && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {languages.map((l) => (
                      <div
                        key={l.code}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border p-2 transition-all hover:border-sanction hover:shadow-card',
                          i18n.language === l.code
                            ? 'border-sanction bg-sanction-tint'
                            : 'border-rule-strong bg-surface'
                        )}
                      >
                        <button type="button" onClick={() => promptConfirmation(l.code)} className="flex min-h-12 flex-1 flex-col items-start justify-center px-2 text-left">
                          <span className="font-display text-[1.0625rem] font-bold text-ink">{l.nativeName}</span>
                          <span className="font-mono text-micro text-ink-3">{l.name}</span>
                        </button>
                        <SpeakButton text={l.nativeName} language={l.code} />
                      </div>
                    ))}
                  </div>
                )}

                {/* A single answer surface. The state field also filters its choices. */}
                <form onSubmit={handleTextSubmit} className="space-y-3">
                  {(step.kind === 'text' || step.kind === 'number' || step.kind === 'searchChoice') && (
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <Input
                          key={step.id}
                          type={step.kind === 'number' ? 'number' : 'text'}
                          inputMode={step.kind === 'number' ? 'numeric' : undefined}
                          aria-label={questionText}
                          value={textInput}
                          onChange={(event) => {
                            setTextInput(event.target.value);
                            setInputError(false);
                          }}
                          placeholder={t(step.placeholderKey ?? 'onboarding.stateSearchPlaceholder')}
                          className="h-14 text-lg sm:text-lg"
                        />
                      </div>
                      <Button type="submit" disabled={!textInput.trim()} aria-label={t('common.next')}
                        className="h-14 shrink-0 px-4">
                        <span className="hidden sm:inline">{t('common.next')}</span>
                        <ArrowRight className="h-5 w-5 rtl:rotate-180" />
                      </Button>
                    </div>
                  )}
                  {inputError && (
                    <p role="alert" className="text-sm text-seal">{t('voice.notHeard')}</p>
                  )}
                  <MicButton
                    key={location.key}
                    size="lg"
                    forceEnabled
                    showTranscript
                    continuousConversation={interactionMode === 'voice'}
                    autoStart={interactionMode === 'voice' && voiceListeningReady}
                    idleTimeoutMs={15_000}
                    recognitionLanguage={step.id === 'language' ? 'auto' : undefined}
                    onResult={handleVoiceInput}
                  />
                  {step.id === 'state' && (
                    <div className="flex max-h-80 flex-wrap gap-2 overflow-y-auto p-1">
                      {filteredStates.map(({ value, label }) => (
                        <button key={value} type="button" aria-pressed={answered === value}
                          onClick={() => promptConfirmation(value)}
                          className="min-h-11 rounded-xl border border-rule-strong bg-surface px-3 py-2 text-base font-medium text-ink hover:border-sanction aria-pressed:border-sanction aria-pressed:bg-sanction-tint">
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              </div>
            )}

          </div>
        ) : (
          /* -------------------- Profile Summary Screen -------------------- */
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="rounded-2xl border border-rule bg-surface p-6 shadow-card">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sanction text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-[1.25rem] font-bold text-ink">
                    {t('onboarding.summaryTitle')}
                  </h2>
                  <p className="text-[0.875rem] text-ink-2">
                    {t('onboarding.summaryDesc')}
                  </p>
                </div>
              </div>

              {/* Attributes Sheet */}
              <div className="mt-6 divide-y divide-rule border-y border-rule">
                {steps
                  .filter((s) => s.field && profileDraft[s.field] !== undefined)
                  .map((s) => {
                    const rawVal = profileDraft[s.field!];
                    const displayVal = formatDisplayValue(s, rawVal as string | number);
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 py-3 text-base [overflow-wrap:anywhere]"
                      >
                        <div>
                          <span className="font-medium text-ink-3 block text-xs">
                            {t(s.questionKey)}
                          </span>
                          <span className="font-semibold text-ink">
                            {displayVal}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => goToStep(steps.indexOf(s), 'edit')}
                          className="text-xs text-sanction hover:bg-sanction/10"
                        >
                          <Edit2 className="mr-1 h-3 w-3" />
                          {t('onboarding.editField')}
                        </Button>
                      </div>
                    );
                  })}
              </div>

              {/* Confirmation Action */}
              <div className="mt-6 flex flex-col gap-3">
                {interactionMode !== 'typing' && (
                  <div className="flex flex-col items-center gap-2 rounded-xl border border-sanction-edge bg-sanction-tint/40 p-4">
                    <p className="text-center text-sm text-ink-2">{t('onboarding.voiceSummaryPrompt')}</p>
                    <MicButton
                      size="lg"
                      showTranscript
                      continuousConversation={interactionMode === 'voice'}
                      autoStart={interactionMode === 'voice' && voiceListeningReady}
                      idleTimeoutMs={15_000}
                      onResult={handleSummaryVoice}
                    />
                  </div>
                )}
                <Button
                  onClick={handleFinalSave}
                  disabled={save.isPending || extractingStory || !profileDraft.currentState}
                  className="w-full min-h-11 h-auto whitespace-normal py-3 text-[1rem] font-semibold bg-sanction hover:bg-sanction/90 text-white shadow-card"
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  {t('onboarding.saveAndShow')}
                </Button>

                {(inputError || save.isError) && (
                  <p role="alert" className="text-seal">{t(save.isError ? 'profile.saveFailed' : 'onboarding.storyError')}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {!showSummary && !pendingConfirmation && view === 'question' && step.field && (
          <div className="mt-6 flex justify-end border-t border-rule pt-3">
            <button type="button" onClick={handleSkipAll}
              className="min-h-11 text-sm font-medium text-ink-2 underline-offset-4 hover:underline">
              {t('onboarding.skipAll')}
            </button>
          </div>
        )}
      </main>

      {/* -------------------- Assisted Support Modal ("Need Help?") -------------------- */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl border border-rule bg-surface p-6 shadow-focus animate-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-ochre/15 text-ochre">
                <HelpCircle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-[1.125rem] font-bold text-ink">
                  {t('onboarding.helpTitle')}
                </h3>
                <p className="text-xs text-ink-2">{t('onboarding.helpDesc')}</p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-start gap-3 rounded-xl border border-rule bg-paper p-3.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-sanction" />
                <div>
                  <p className="font-semibold text-xs text-ink">
                    {t('onboarding.cscOption')}
                  </p>
                  <p className="text-micro text-ink-3">
                    {t('onboarding.cscDescription')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-rule bg-paper p-3.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-sanction" />
                <div>
                  <p className="font-semibold text-xs text-ink">
                    {t('onboarding.volunteerOption')}
                  </p>
                  <p className="text-micro text-ink-3">
                    {t('onboarding.volunteerDescription')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-rule bg-paper p-3.5">
                <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-seal" />
                <div>
                  <p className="font-semibold text-xs text-ink">
                    {t('onboarding.officialContactOption')}
                  </p>
                  <p className="text-micro text-ink-3">
                    {t('onboarding.officialContactDescription')}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowHelpModal(false)}
                className="w-full"
              >
                {t('onboarding.closeHelp')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

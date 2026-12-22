import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Loader2,
  Mic,
  HelpCircle,
  PhoneCall,
  Volume2,
  VolumeX,
  Sparkles,
  Search,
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
  const navigate = useNavigate();
  const location = useLocation();
  const destination = (location.state as { from?: string } | null)?.from || '/dashboard';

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
    applyExtractedProfile,
    save,
    profileDraft
  } = useOnboarding(startingMode ? 2 : 0);

  // Mode and conversational states
  const [showSummary, setShowSummary] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [storyInput, setStoryInput] = useState('');
  const [storyError, setStoryError] = useState(false);
  const [extractingStory, setExtractingStory] = useState(false);
  const [stateSearch, setStateSearch] = useState('');
  const [simplifiedExplanation, setSimplifiedExplanation] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [stateOnlyOnboarding, setStateOnlyOnboarding] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(true);
  const [interactionMode, setInteractionMode] = useState<'voice' | 'typing' | null>(startingMode);
  const [voiceListeningReady, setVoiceListeningReady] = useState(false);
  const voicePromptTokenRef = useRef(0);

  const { say, speaking: isSpeaking, stop } = useSpeak();
  const { texts: localizedStates } = useLiveTranslation(STATES, {
    context: 'Indian state and union territory names',
    enabled: step?.id === 'state'
  });
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const languages = getAvailableLanguages();

  const speakThenListen = useCallback((text: string) => {
    if (interactionMode !== 'voice') return;
    const token = ++voicePromptTokenRef.current;
    setVoiceListeningReady(false);
    void say(text).then(
      () => { if (voicePromptTokenRef.current === token) setVoiceListeningReady(true); },
      () => { if (voicePromptTokenRef.current === token) setVoiceListeningReady(true); }
    );
  }, [interactionMode, say]);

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

  // Auto-scroll when conversation advances
  useEffect(() => {
    if (typeof chatEndRef.current?.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [index, pendingConfirmation, showSummary, simplifiedExplanation]);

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

  // Clean up simplified explanation when step changes
  useEffect(() => {
    setSimplifiedExplanation(null);
    setTextInput('');
    setStateSearch('');
  }, [index]);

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

    if (stateOnlyOnboarding && confirmedStepId === 'state') {
      setStateOnlyOnboarding(false);
      if (interactionMode === 'voice') setVoiceListeningReady(false);
      setShowSummary(true);
      return;
    }

    if (isLast) {
      if (interactionMode === 'voice') setVoiceListeningReady(false);
      setShowSummary(true);
    } else {
      next();
    }
  };

  /** Rejects the pending value and allows re-answering */
  const rejectPendingValue = () => {
    if (interactionMode === 'voice') setVoiceListeningReady(false);
    setPendingConfirmation(null);
    inputRef.current?.focus();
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
        // Keep the transcript visible so the person can retry or choose a
        // language from the native-name buttons below.
        setTextInput(spoken.trim());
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
        setTextInput(spoken);
      }
      return;
    }

    if (step.id === 'age') {
      const parsed = parseSpokenAgeOrBirthYear(spoken, i18n.language);
      if (parsed !== null) {
        promptConfirmation(parsed.age);
      } else {
        setTextInput(spoken);
      }
      return;
    }

    if (step.choices) {
      const matched = matchSpokenChoice(spoken, step.choices, labelMap);
      if (matched) {
        promptConfirmation(matched);
      } else {
        setTextInput(spoken);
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

  /** Manual text submission */
  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || !step) return;

    if (step.id === 'language') {
      const heard = textInput.toLocaleLowerCase(i18n.language).trim();
      const matched = languages.find((language) =>
        [language.name, language.nativeName, language.code].some((label) =>
          heard.includes(label.toLocaleLowerCase(i18n.language))
        )
      );
      if (matched) promptConfirmation(matched.code);
      return;
    }

    if (step.id === 'age') {
      const parsed = parseSpokenAgeOrBirthYear(textInput, i18n.language);
      if (parsed !== null) {
        promptConfirmation(parsed.age);
      }
      return;
    }

    promptConfirmation(textInput.trim());
    setTextInput('');
  };

  /** Let someone describe their situation naturally, then review every extracted field. */
  const extractStory = async (spokenStory = storyInput) => {
    if (spokenStory.trim().length < 8 || extractingStory) return;
    setStoryError(false);
    setExtractingStory(true);
    try {
      const response = await apiClient.post('/profile/extract-story', {
        story: spokenStory.trim(),
        language: i18n.language
      });
      const extracted = response.data?.data?.profile;
      if (!extracted || typeof extracted !== 'object') throw new Error('Profile was not returned');
      applyExtractedProfile(extracted);
      setStoryInput('');

      if (!extracted.currentState) {
        const stateStep = steps.findIndex((item) => item.id === 'state');
        if (stateStep >= 0) goToStep(stateStep);
      } else {
        if (interactionMode === 'voice') setVoiceListeningReady(false);
        setShowSummary(true);
      }
    } catch {
      setStoryError(true);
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
      navigate(destination, { replace: true, state: location.state });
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

  /** Let a citizen skip optional questions while preserving required location. */
  const handleSkipAll = () => {
    if (profileDraft.currentState) {
      if (interactionMode === 'voice') setVoiceListeningReady(false);
      setShowSummary(true);
      return;
    }
    const stateStep = steps.findIndex((item) => item.id === 'state');
    if (stateStep >= 0) {
      setStateOnlyOnboarding(true);
      setShowSummary(false);
      setPendingConfirmation(null);
      goToStep(stateStep);
    }
  };

  // Filtered states for state picker
  const filteredStates = useMemo(() => {
    if (!stateSearch.trim()) return STATES.slice(0, 8).map((value) => ({
      value,
      label: localizedStates[STATES.indexOf(value)] || value
    }));
    const q = stateSearch.toLowerCase();
    return STATES.flatMap((value, index) => {
      const label = localizedStates[index] || value;
      return value.toLowerCase().includes(q) || label.toLowerCase().includes(q)
        ? [{ value, label }]
        : [];
    });
  }, [stateSearch, localizedStates]);

  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-paper">
      {/* Header Bar */}
      <header className="sticky top-0 z-20 border-b border-rule bg-paper/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="text-ink-2 hover:text-ink"
          >
            <Link to="/welcome" state={{ from: destination }}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              {t('common.back')}
            </Link>
          </Button>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sanction/10 px-3 py-1 font-mono text-micro font-semibold text-sanction">
              <Sparkles className="h-3.5 w-3.5" />
              {t('onboarding.aiTitle')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSelector variant="compact" />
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

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowHelpModal(true)}
              className="gap-1.5 text-xs text-ink-2 hover:text-sanction"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">{t('onboarding.needHelp')}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Conversation Container */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col p-4 sm:p-6">
        {/* Progress indicator */}
        {!showSummary && (
          <div className="mb-6">
            <div className="flex items-center justify-between text-xs text-ink-3">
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
          <div className="flex-1 space-y-5">
            {/* AI Message Bubble */}
            <div className="flex items-start gap-3">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sanction text-white shadow-card">
                <Bot className="h-4 w-4" />
              </div>
              <div className="max-w-[90%] rounded-2xl rounded-tl-none border border-rule bg-surface p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-[1.125rem] font-semibold leading-snug text-ink sm:text-[1.25rem]">
                    {questionText}
                  </h2>
                  <SpeakButton text={questionText} />
                </div>

                {noteText && (
                  <p className="mt-1.5 text-[0.875rem] text-ink-2">
                    {noteText}
                  </p>
                )}

                {step?.id === 'age' && (
                  <p className="mt-2 text-micro text-ink-3">
                    💡 {t('onboarding.birthYearHint')}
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
                    className="inline-flex items-center gap-1 text-micro font-medium text-sanction underline-offset-4 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('onboarding.rephraseSimpler')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(true)}
                    className="inline-flex items-center gap-1 text-micro font-medium text-ink-3 hover:text-ink"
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
                  <div className="flex-1">
                    <p className="font-display text-[1rem] font-semibold text-ink">
                      {t('onboarding.aiUnderstoodPrompt', {
                        field: pendingConfirmation.fieldLabel,
                        value: pendingConfirmation.displayValue
                      })}
                    </p>
                    <p className="mt-1 text-xs text-ink-2">
                      {t('onboarding.confirmQuestion')}
                    </p>

                    {interactionMode !== 'typing' && (
                      <div className="mt-3">
                        <MicButton
                          size="lg"
                          showTranscript
                          showPrivacyNotice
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
                        className="bg-sanction text-white hover:bg-sanction/90"
                      >
                        <Check className="mr-1.5 h-4 w-4" />
                        {t('onboarding.confirmYes')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={rejectPendingValue}
                        className="border-rule-strong text-ink hover:bg-rule/30"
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
                {step.id === 'name' && (
                  <section className="rounded-2xl border border-sanction-edge bg-sanction-tint/40 p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sanction text-white">
                        <Mic className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-[1rem] font-semibold text-ink">
                          {t('onboarding.aiTitle')}
                        </h3>
                        <p className="mt-1 text-[0.875rem] leading-relaxed text-ink-2">
                          {t('onboarding.aiDesc')}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-end gap-2">
                      <textarea
                        value={storyInput}
                        onChange={(event) => {
                          setStoryInput(event.target.value);
                          setStoryError(false);
                        }}
                        rows={3}
                        maxLength={3000}
                        placeholder={t('onboarding.storyPlaceholder')}
                        className="min-w-0 flex-1 resize-y rounded-xl border border-rule-strong bg-surface px-3 py-3 text-[1rem] leading-relaxed text-ink outline-none placeholder:text-ink-4 focus:border-sanction focus:ring-4 focus:ring-sanction/12"
                      />
                      {interactionMode !== 'typing' && (
                        <MicButton
                          size="lg"
                          showTranscript
                          showPrivacyNotice
                          onResult={(spoken) => {
                            const completeStory = `${storyInput}${storyInput ? ' ' : ''}${spoken}`.trim();
                            setStoryInput(completeStory);
                            setStoryError(false);
                            void extractStory(completeStory);
                          }}
                        />
                      )}
                    </div>
                    <p className="mt-2 text-[0.75rem] leading-relaxed text-ink-3">
                      {t('onboarding.storyPrivacy')}
                    </p>
                    {storyError && (
                      <p role="alert" className="mt-2 text-[0.8125rem] text-seal">
                        {t('onboarding.storyError')}
                      </p>
                    )}
                    <Button
                      type="button"
                      className="mt-3 min-h-11 w-full sm:w-auto"
                      disabled={storyInput.trim().length < 8 || extractingStory}
                      onClick={() => void extractStory()}
                    >
                      {extractingStory && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {extractingStory ? t('common.working') : t('onboarding.storyExtract')}
                    </Button>
                  </section>
                )}

                {/* 1. Categorical / Choice Options */}
                {step.kind === 'choice' && step.choices && (
                  <div
                    className={cn(
                      'grid gap-2.5',
                      step.columns === 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
                    )}
                  >
                    {step.choices.map((choice) => {
                      const Icon = choice.icon;
                      const label = labelFor(choice);
                      return (
                        <div
                          key={choice.value}
                          className="flex items-center gap-2 rounded-xl border border-rule-strong bg-surface p-2 transition-all hover:border-sanction hover:bg-sanction-tint hover:shadow-card"
                        >
                          <button type="button" onClick={() => handleSelectChoice(choice.value)} className="flex min-h-12 flex-1 items-center gap-3 p-1.5 text-left active:scale-[0.99]">
                            {Icon ? (
                              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sanction/10 text-sanction"><Icon className="h-5 w-5" /></div>
                            ) : (
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-rule-strong text-xs font-bold text-ink-3">•</span>
                            )}
                            <span className="font-display text-[0.9375rem] font-semibold text-ink">{label}</span>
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

                {/* 3. State Search / Chips Choice */}
                {step.kind === 'searchChoice' && step.id === 'state' && (
                  <div className="space-y-3 rounded-xl border border-rule bg-surface p-4">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
                      <Input
                        value={stateSearch}
                        onChange={(e) => setStateSearch(e.target.value)}
                        placeholder={t('onboarding.stateSearchPlaceholder')}
                        className="pl-9 text-[0.9375rem]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {filteredStates.map(({ value, label }) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => promptConfirmation(value)}
                          className="rounded-lg border border-rule-strong bg-paper px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-sanction hover:bg-sanction-tint hover:text-sanction"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Adaptive Input Bar (Voice + Typing Fallback) */}
                <form
                  onSubmit={handleTextSubmit}
                  className="rounded-xl border border-rule-strong bg-surface p-2 shadow-card transition-all focus-within:border-sanction focus-within:ring-2 focus-within:ring-sanction/10"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      ref={inputRef}
                      type={step.kind === 'number' ? 'number' : 'text'}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder={
                        step.placeholderKey
                          ? t(step.placeholderKey)
                          : t('onboarding.inputPlaceholder')
                      }
                      className="border-none bg-transparent shadow-none focus-visible:ring-0 text-[0.9375rem]"
                    />

                    {/* Speech input with visual cue */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {interactionMode !== 'typing' && (
                        <MicButton
                          showTranscript
                          showPrivacyNotice
                          continuousConversation={interactionMode === 'voice'}
                          autoStart={interactionMode === 'voice' && voiceListeningReady}
                          idleTimeoutMs={15_000}
                          recognitionLanguage={step.id === 'language' ? 'auto' : undefined}
                          onResult={handleVoiceInput}
                        />
                      )}
                      {textInput.trim() && (
                        <Button type="submit" size="sm" className="h-9 px-3">
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </form>

                {/* Micro hint */}
                <p className="text-center text-micro text-ink-3">
                  {t('onboarding.aiSubtitle')}
                </p>
              </div>
            )}

            <div ref={chatEndRef} />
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
                  .filter((s) => s.field && profileDraft[s.field])
                  .map((s) => {
                    const rawVal = profileDraft[s.field!];
                    const displayVal = formatDisplayValue(s, rawVal as any);
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between py-3 text-[0.875rem]"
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
                          onClick={() => {
                            setShowSummary(false);
                            const targetIdx = steps.findIndex((x) => x.id === s.id);
                            if (targetIdx >= 0) {
                              setPendingConfirmation(null);
                              goToStep(targetIdx);
                            }
                          }}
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
                      showPrivacyNotice
                      continuousConversation={interactionMode === 'voice'}
                      autoStart={interactionMode === 'voice' && voiceListeningReady}
                      idleTimeoutMs={15_000}
                      onResult={handleSummaryVoice}
                    />
                  </div>
                )}
                <Button
                  onClick={handleFinalSave}
                  disabled={save.isPending}
                  className="w-full h-11 text-[1rem] font-semibold bg-sanction hover:bg-sanction/90 text-white shadow-card"
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  {t('onboarding.saveAndShow')}
                </Button>

                <Button
                  variant="outline"
                  onClick={() => setShowSummary(false)}
                  className="w-full text-ink-2"
                >
                  {t('common.back')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Footer Actions */}
        <div className="mt-8 flex items-center justify-between border-t border-rule pt-4 text-xs text-ink-3">
          {index > 0 && !showSummary ? (
            <button
              type="button"
              onClick={back}
              className="inline-flex items-center gap-1 hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3" />
              {t('onboarding.previousQuestion')}
            </button>
          ) : (
            <span />
          )}

          {step?.id !== 'language' && step?.id !== 'interactionMode' && (
            <button
              type="button"
              onClick={handleSkipAll}
              className="hover:text-ink underline-offset-4 hover:underline"
            >
              {t('onboarding.skipAll')}
            </button>
          )}
        </div>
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

import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Bookmark, BellRing, ListChecks, Search, Eye, EyeOff, Fingerprint } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { LanguageSelector } from '../components/ui/LanguageSelector';
import { cn } from '../lib/utils';
import { MicButton } from '../voice';
import { useSpeak } from '../voice';
import { toAsciiDigits } from '../lib/digits';
import { spokenPhone } from '../voice/phoneSpeech';
import { useInteractionMode } from '../access/interactionMode';
import { BrandMark } from '../components/BrandMark';

type Method = 'otp' | 'password';

const ACCOUNT_ADDS = [
  { icon: Search, key: 'add1' },
  { icon: Bookmark, key: 'add2' },
  { icon: ListChecks, key: 'add3' },
  { icon: BellRing, key: 'add4' }
];

function readableError(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data
    ?.error?.message;
  return message || fallback;
}

/** Speech recognition commonly returns a phone/OTP as localized digits or words. */
function digitsFromSpeech(transcript: string): string {
  const words: Record<string, string> = {};
  const digitWords = [
    ['zero', 'oh', 'शून्य', 'শূন্য', 'શૂન્ય', 'ਸਿਫ਼ਰ', 'ਸੁੰਨ', 'صفر', 'ಸೊನ್ನೆ', 'பூஜ்ஜியம்', 'సున్నా', 'പൂജ്യം'],
    ['one', 'एक', 'એક', 'এক', 'ਇੱਕ', 'ایک', 'ಒಂದು', 'ஒன்று', 'ఒకటి', 'ഒന്ന്'],
    ['two', 'दो', 'दोन', 'দুই', 'બે', 'ਦੋ', 'دو', 'ಎರಡು', 'இரண்டு', 'రెండు', 'രണ്ട്'],
    ['three', 'तीन', 'ત્રણ', 'তিন', 'ਤਿੰਨ', 'تین', 'ಮೂರು', 'மூன்று', 'మూడు', 'മൂന്ന്'],
    ['four', 'चार', 'ચાર', 'চার', 'ਚਾਰ', 'چار', 'ನಾಲ್ಕು', 'நான்கு', 'నాలుగు', 'നാല്'],
    ['five', 'पाँच', 'पांच', 'पाच', 'પાંચ', 'পাঁচ', 'ਪੰਜ', 'پانچ', 'ಐದು', 'ஐந்து', 'ఐదు', 'അഞ്ച്'],
    ['six', 'छह', 'सहा', 'છ', 'ছয়', 'ছয়', 'ਛੇ', 'چھ', 'ಆರು', 'ஆறு', 'ఆరు', 'ആറ്'],
    ['seven', 'सात', 'સાત', 'সাত', 'ਸੱਤ', 'سات', 'ಏಳು', 'ஏழு', 'ఏడు', 'ഏഴ്'],
    ['eight', 'आठ', 'આઠ', 'আট', 'ਅੱਠ', 'آٹھ', 'ಎಂಟು', 'எட்டு', 'ఎనిమిది', 'എട്ട്'],
    ['nine', 'नौ', 'नऊ', 'નવ', 'নয়', 'নয়', 'ਨੌਂ', 'نو', 'ಒಂಬತ್ತು', 'ஒன்பது', 'తొమ్మిది', 'ഒമ്പത്']
  ];
  digitWords.forEach((aliases, digit) => aliases.forEach((word) => { words[word] = String(digit); }));
  // Recognisers often mix digit words and numeric chunks in the same turn.
  const tokens = toAsciiDigits(transcript).toLocaleLowerCase().match(/\d+|[\p{L}\p{M}]+/gu) ?? [];
  return tokens.map(token => /^\d+$/.test(token) ? token : words[token] ?? '').join('');
}

export const LoginPage: React.FC<{ mode?: 'signin' | 'signup' }> = ({ mode = 'signin' }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    requestOtp,
    signInWithOtp,
    signUpWithOtp,
    signInWithPasskey,
    signInWithPasskeyOnly,
    signUpWithPasskey,
    registerPasskey,
    signInWithPassword,
    registerWithPassword,
    requestPasswordReset,
    confirmPasswordReset
  } = useAuth();

  // Where the guest was headed before the door. Set by RequireAuth, and by
  // every call to action on the landing page.
  const requestedDestination = (location.state as { from?: string } | null)?.from;
  const from = requestedDestination && requestedDestination.startsWith('/') && !requestedDestination.startsWith('//') && !/^\/(login|signup)(?:[/?#]|$)/.test(requestedDestination)
    ? requestedDestination
    : '/dashboard';
  const assistantHandoff = (location.state as { assistantHandoff?: unknown } | null)?.assistantHandoff;
  const continueAfterAuthentication = () => navigate(from, {
    replace: true,
    ...(assistantHandoff ? { state: { assistantHandoff } } : {})
  });
  const interactionMode = useInteractionMode();
  const { say, stop } = useSpeak();

  const [method, setMethod] = useState<Method>('otp');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [savePasskey, setSavePasskey] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const isRegister = mode === 'signup';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const otpRef = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const passwordTimeoutRef = useRef<number | null>(null);

  // A reset link lands here as /login?token=… — arriving with one means the
  // citizen is mid-reset, so open straight at the new-password step.
  const tokenFromLink = new URLSearchParams(location.search).get('token') ?? '';
  const [resetStage, setResetStage] = useState<'off' | 'request' | 'confirm'>(
    tokenFromLink ? 'confirm' : 'off'
  );
  const [resetToken, setResetToken] = useState(tokenFromLink);
  const [voiceStage, setVoiceStage] = useState<'phone' | 'confirmPhone' | 'otp'>('phone');
  const [voicePromptReady, setVoicePromptReady] = useState(false);
  const phoneDigitsRef = useRef('');
  const otpDigitsRef = useRef('');
  const [digitPreview, setDigitPreview] = useState('');
  const [manualEntry, setManualEntry] = useState(false);
  const confirmedByVoice = useRef(false);
  const promptId = useRef(0);
  const accountRoute = location.state as {
    accountNotice?: 'signupRequired' | 'accountExists';
    accountMethod?: Method;
    accountPhone?: string;
    accountEmail?: string;
  } | null;

  useEffect(() => {
    if (!accountRoute?.accountNotice) return;
    promptId.current++;
    setMethod(accountRoute.accountMethod ?? 'otp');
    setPhone(accountRoute.accountPhone ?? '');
    setEmail(accountRoute.accountEmail ?? '');
    setPassword('');
    setOtp('');
    setOtpSent(false);
    setVoiceStage('phone');
    setVoicePromptReady(false);
    setDigitPreview('');
    setError('');
    setNotice('');
    setManualEntry(false);
    setResetStage('off');
    phoneDigitsRef.current = '';
    otpDigitsRef.current = '';
  }, [location.key]);

  const redirectAccountError = (err: unknown): boolean => {
    const code = (err as { response?: { data?: { error?: { code?: string } } } })?.response?.data?.error?.code;
    const notice = !isRegister && code === 'ACCOUNT_NOT_FOUND' ? 'signupRequired'
      : isRegister && (code === 'ACCOUNT_EXISTS' || code === 'USER_EXISTS') ? 'accountExists' : null;
    if (!notice) return false;
    promptId.current++;
    stop();
    navigate(notice === 'signupRequired' ? '/signup' : '/login', {
      replace: true,
      state: { from, assistantHandoff, accountNotice: notice, accountMethod: method,
        accountPhone: phone, accountEmail: email }
    });
    return true;
  };

  const speakThenListen = (prompt: string) => {
    const id = ++promptId.current;
    setVoicePromptReady(false);
    const ready = () => { if (id === promptId.current) setVoicePromptReady(true); };
    void say(prompt).then(ready, ready);
  };

  const beginTyping = () => {
    if (!manualEntry) {
      promptId.current++;
      setVoicePromptReady(false);
      setManualEntry(true);
      stop();
    }
    setDigitPreview('');
  };

  useEffect(() => {
    return () => {
      if (passwordTimeoutRef.current !== null) {
        window.clearTimeout(passwordTimeoutRef.current);
      }
    };
  }, []);

  const togglePasswordVisibility = () => {
    if (showPassword) {
      setShowPassword(false);
      if (passwordTimeoutRef.current !== null) {
        window.clearTimeout(passwordTimeoutRef.current);
        passwordTimeoutRef.current = null;
      }
    } else {
      setShowPassword(true);
      if (passwordTimeoutRef.current !== null) {
        window.clearTimeout(passwordTimeoutRef.current);
      }
      passwordTimeoutRef.current = window.setTimeout(() => {
        setShowPassword(false);
        passwordTimeoutRef.current = null;
      }, 60000);
    }
  };

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  // The prompt depends on the turn, never on partially entered digits.
  const phoneForSpeech = voiceStage === 'phone' ? '' : spokenPhone(phone, i18n.language);
  useEffect(() => {
    if (interactionMode !== 'voice' || method !== 'otp' || resetStage !== 'off' || manualEntry) {
      promptId.current++;
      setVoicePromptReady(false);
      return;
    }

    const nextPrompt = otpSent
      ? confirmedByVoice.current
        ? t('login.otpLabel')
        : t('login.otpSent', { phone: phoneForSpeech })
      : voiceStage === 'confirmPhone'
        ? `${phoneForSpeech}. ${t('onboarding.confirmQuestion')}`
        : t('login.errPhone');
    const prompt = !otpSent && voiceStage === 'phone' && accountRoute?.accountNotice
      ? `${t(`login.${accountRoute.accountNotice}`)} ${nextPrompt}` : nextPrompt;
    // Discard a superseded mount before starting device audio.
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) speakThenListen(prompt); });
    return () => { cancelled = true; promptId.current++; };
  }, [interactionMode, manualEntry, method, otpSent, phoneForSpeech, resetStage, t, voiceStage, location.key]);

  const sendOtp = async () => {
    if (digitPreview) return;
    setError('');
    setVoicePromptReady(false);
    if (phone.replace(/\D/g, '').length < 10) {
      setError(t('login.errPhone'));
      if (interactionMode === 'voice') speakThenListen(t('login.errPhone'));
      return;
    }
    setBusy(true);
    try {
      await requestOtp(phone);
      confirmedByVoice.current = voiceStage === 'confirmPhone';
      setManualEntry(false);
      setOtpSent(true);
      setVoiceStage('otp');
      setSecondsLeft(30);
      setNotice(t('login.otpSent', { phone }));
      window.setTimeout(() => otpRef.current?.focus(), 60);
    } catch (err) {
      setError(readableError(err, t('login.errSend')));
      if (interactionMode === 'voice') speakThenListen(t('login.errSend'));
    } finally {
      setBusy(false);
    }
  };

  const verifySpokenOtp = async (transcript: string) => {
    const code = digitsFromSpeech(transcript).slice(0, 6);
    if (code.length !== 6) {
      speakThenListen(t('login.errOtp'));
      return;
    }

    setOtp(code);
    setError('');
    setBusy(true);
    setVoicePromptReady(false);
    try {
      if (isRegister) await signUpWithOtp(phone, code);
      else await signInWithOtp(phone, code);
      if (savePasskey) {
        try { await registerPasskey(); }
        catch { setNotice('Sign-in worked. Passkey setup was not completed; you can try again later.'); }
      }
      continueAfterAuthentication();
    } catch (err) {
      otpDigitsRef.current = '';
      setOtp('');
      setDigitPreview('');
      if (redirectAccountError(err)) return;
      setError(readableError(err, t('login.errOtp')));
      if (interactionMode === 'voice') speakThenListen(t('login.errOtp'));
    } finally {
      setBusy(false);
    }
  };

  // The interim hypothesis replaces the preceding preview. Only a completed
  // turn contributes to the accumulated digits for the next turn.
  const captureDigits = (text: string) => {
    const chunk = digitsFromSpeech(text);
    if (!chunk) return '';
    if (voiceStage === 'otp') {
      return (chunk.length >= 6 ? chunk : otpDigitsRef.current + chunk).slice(0, 6);
    }
    return (chunk.length >= 10 ? chunk : phoneDigitsRef.current + chunk).slice(-10);
  };

  const handleLoginVoice = (transcript: string) => {
    setDigitPreview('');
    if (busy) return;
    if (voiceStage === 'phone') {
      const digits = captureDigits(transcript);
      if (!digits) return;
      setPhone(digits);
      if (digits.length < 10) {
        phoneDigitsRef.current = digits;
        setVoicePromptReady(true);
        return;
      }
      phoneDigitsRef.current = '';
      setManualEntry(false);
      setVoicePromptReady(false);
      setVoiceStage('confirmPhone');
      return;
    }

    if (voiceStage === 'confirmPhone') {
      setVoicePromptReady(false);
      const answer = transcript.toLocaleLowerCase().normalize('NFKC');
      const yes = /\b(?:yes|yeah|correct|confirm|okay|ok|send)\b|हाँ|हां|ठीक|सही|ಹೌದು|ಸರಿ|ஆம்|சரி|అవును|సరే|അതെ|ശരി|होय|बरोबर|હા|હ্যাঁ|ঠিক|ਹਾਂ|ٹھیک|ہاں/iu.test(answer);
      const no = /\b(?:no|change|wrong|not correct)\b|नहीं|गलत|ಇಲ್ಲ|ಬೇಡ|இல்லை|வேண்டாம்|కాదు|വേണ്ട|இല്ല|नाही|ચોક્કસ નહીં|না|ਨਹੀਂ|نہیں/iu.test(answer);
      if (no) {
        setPhone('');
        phoneDigitsRef.current = '';
        otpDigitsRef.current = '';
        setDigitPreview('');
        setError('');
        setVoiceStage('phone');
      } else if (yes) {
        void sendOtp();
      } else {
        speakThenListen(`${t('onboarding.confirmQuestion')} ${t('onboarding.confirmYes')} ${t('login.sendCode')}. ${t('onboarding.confirmChange')}.`);
      }
      return;
    }

    const code = captureDigits(transcript);
    if (!code) return;
    setOtp(code);
    otpDigitsRef.current = code.length < 6 ? code : '';
    if (code.length === 6 && interactionMode === 'voice') {
      setVoicePromptReady(false);
      void verifySpokenOtp(code);
    } else {
      setVoicePromptReady(true);
    }
  };

  const signInWithPhonePasskey = async () => {
    setError(''); setBusy(true);
    try { await signInWithPasskey(phone); continueAfterAuthentication(); }
    catch (err) { setError(readableError(err, 'Passkey sign-in failed. Try a code instead.')); }
    finally { setBusy(false); }
  };

  const enterWithPasskey = async (createAccount: boolean) => {
    setError(''); setBusy(true);
    try {
      if (createAccount) await signUpWithPasskey();
      else await signInWithPasskeyOnly();
      continueAfterAuthentication();
    } catch (err) {
      setError(readableError(err, createAccount ? 'Passkey signup failed. Try again or use phone verification.' : 'No matching passkey was found. Create an account or use phone verification.'));
    } finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || digitPreview) return;
    setError('');
    setBusy(true);
    try {
      if (resetStage === 'request') {
        await requestPasswordReset(email);
        // Deliberately the same message whether or not the address exists —
        // this form must not become a way to test who has an account.
        setNotice(t('login.resetSent'));
        setResetStage('confirm');
        return;
      }

      if (resetStage === 'confirm') {
        await confirmPasswordReset(resetToken.trim(), password);
        continueAfterAuthentication();
        return;
      }

      if (method === 'otp') {
        if (!otpSent) {
          await sendOtp();
          return;
        }
        if (isRegister) await signUpWithOtp(phone, otp);
        else await signInWithOtp(phone, otp);
        if (savePasskey) {
          try { await registerPasskey(); setNotice('This phone can now sign in with its fingerprint or screen lock.'); }
          catch { setNotice('Sign-in worked. Passkey setup was not completed; you can try again later.'); }
        }
      } else {
        if (isRegister) {
          await registerWithPassword(email, password);
        } else {
          await signInWithPassword(email, password);
        }
      }
      continueAfterAuthentication();
    } catch (err) {
      if (redirectAccountError(err)) return;
      if (method === 'otp' && otpSent) {
        otpDigitsRef.current = '';
        setOtp('');
        setDigitPreview('');
        if (interactionMode === 'voice') speakThenListen(t('login.errOtp'));
      }
      setError(
        readableError(
          err,
          resetStage !== 'off'
            ? t('login.errReset')
            : method === 'otp'
              ? t('login.errOtp')
              : t('login.errPassword')
        )
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper px-4 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] w-full max-w-6xl overflow-hidden rounded-3xl border border-rule bg-white shadow-[0_14px_44px_rgba(17,25,54,0.08)] lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      {/* ---- Form side ---- */}
      <div className="flex min-w-0 flex-col px-4 py-5 sm:px-8 sm:py-7 lg:px-12 lg:py-9">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="tap-target flex items-center gap-2.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-sanction/60"
          >
            <BrandMark />
            <span className="font-display text-[0.9375rem] font-semibold text-ink">
              {t('common.appName')}
            </span>
          </Link>
          <LanguageSelector className="w-auto xs:w-[9.5rem]" />
        </div>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-sm">
            <p className="register mb-2">{isRegister ? t('login.createAccountBtn') : t('login.eyebrow')}</p>
            <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.02em]">
              {isRegister ? t('login.createAccountBtn') : t('login.title')}
            </h1>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">
              {t(isRegister ? 'login.signupDesc' : 'login.desc')}
            </p>

            {/* Method switch — irrelevant while resetting a password */}
            <div
              className={cn(
                'mt-7 flex gap-1 rounded-md border border-rule bg-surface p-1',
                resetStage !== 'off' && 'hidden'
              )}
            >
              {(
                [
                  { id: 'otp', label: t('login.tabMobile') },
                  { id: 'password', label: t('login.tabEmail') }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setDigitPreview('');
                    setMethod(tab.id);
                    setError('');
                    setNotice('');
                  }}
                  className={cn(
                    'flex-1 rounded px-3 py-1.5 text-[0.875rem] font-medium transition-colors',
                    method === tab.id
                      ? 'bg-sanction-tint text-sanction'
                      : 'text-ink-2 hover:bg-rule-soft hover:text-ink'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {resetStage === 'off' && method === 'otp' && (
              <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-3">
                {t('login.voicePrivacy')}
              </p>
            )}

              {accountRoute?.accountNotice && (
                <p role="alert" className="rounded-xl border border-ochre-edge bg-ochre-tint px-4 py-3 text-sm leading-relaxed text-ink">
                  {t(`login.${accountRoute.accountNotice}`)}
                </p>
              )}
            <form onSubmit={submit} className="mt-5 space-y-4">
              {resetStage === 'off' && method === 'otp' && !otpSent && (
                <div className="space-y-2">
                  {!isRegister ? (
                    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void enterWithPasskey(false)}>
                      <Fingerprint className="h-4 w-4" /> {t('login.passkeySignIn', 'Sign in with fingerprint or screen lock')}
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void enterWithPasskey(true)}>
                      <Fingerprint className="h-4 w-4" /> {t('login.passkeySignUp', 'Create account with fingerprint or screen lock')}
                    </Button>
                  )}
                  <p className="text-center text-xs text-ink-3">{t('login.passkeyHelp', 'Your phone verifies you. BharatAssist never sees your fingerprint or unlock pattern.')}</p>
                </div>
              )}
              {resetStage !== 'off' ? (
                <>
                  <p className="text-[0.875rem] leading-relaxed text-ink-2">
                    {resetStage === 'request' ? t('login.resetRequestDesc') : t('login.resetConfirmDesc')}
                  </p>

                  {resetStage === 'request' ? (
                    <Input
                      label={t('login.emailLabel')}
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('auth.emailLabel')}
                    />
                  ) : (
                    <>
                      <Input
                        label={t('login.resetCode')}
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder={t('login.resetCodePlaceholder')}
                      />
                      <Input
                        label={t('login.newPassword')}
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('login.passwordMin')}
                      />
                    </>
                  )}

                  <div className="flex justify-between">
                    {resetStage === 'confirm' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetStage('request');
                          setError('');
                        }}
                        className="text-[0.8125rem] text-sanction underline-offset-4 hover:underline"
                      >
                        {t('login.sendAnotherLink')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setResetStage('off');
                        setError('');
                        setNotice('');
                        setPassword('');
                      }}
                      className="ml-auto text-[0.8125rem] text-ink-2 underline-offset-4 hover:underline"
                    >
                      {t('login.backToSignIn')}
                    </button>
                  </div>
                </>
              ) : method === 'otp' ? (
                <>
                  <div className="space-y-3">
                    <Input
                      label={t('login.mobileLabel')}
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={otpSent ? phone : digitPreview || phone}
                      onChange={(e) => {
                        beginTyping();
                        const value = toAsciiDigits(e.target.value);
                        phoneDigitsRef.current = value.replace(/\D/g, '');
                        setVoiceStage('phone');
                        setPhone(value);
                      }}
                      placeholder="98450 00000"
                      disabled={otpSent}
                      hint={otpSent ? undefined : t('login.mobileHint')}
                    />
                    {!otpSent && (
                      <MicButton
                        key={`login-voice-${voiceStage}-${manualEntry}`}
                        size="lg"
                        className="w-full"
                        showTranscript
                        showPrivacyNotice
                        forceEnabled
                        continuousConversation={interactionMode === 'voice'}
                        autoStart={interactionMode === 'voice' && voicePromptReady}
                        idleTimeoutMs={15_000}
                        onPartial={voiceStage === 'phone' ? text => setDigitPreview(captureDigits(text)) : undefined}
                        onResult={handleLoginVoice}
                      />
                    )}
                    {!otpSent && voiceStage === 'phone' && !manualEntry && (digitPreview || phone).length > 0 && (
                      <p role="status" aria-live="polite" className="text-center text-sm text-ink-2">
                        {(digitPreview || phone).length}/10
                      </p>
                    )}
                  </div>

                  {phone.replace(/\D/g, '').length >= 10 && (
                    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void signInWithPhonePasskey()}>
                      <Fingerprint className="h-4 w-4" /> Use this phone’s fingerprint or screen lock
                    </Button>
                  )}

                  {otpSent && (
                    <div className="animate-rise-in space-y-2">
                      <label className="flex items-center gap-2 text-sm text-ink-2">
                        <input type="checkbox" checked={savePasskey} onChange={(event) => setSavePasskey(event.target.checked)} />
                        Set up fingerprint or screen lock on this phone
                      </label>
                      <div className="space-y-3">
                        <Input
                          ref={otpRef}
                          className="font-mono text-lg tracking-[0.4em]"
                          label={t('login.otpLabel')}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={digitPreview || otp}
                          onChange={(e) => {
                            beginTyping();
                            const value = toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6);
                            otpDigitsRef.current = value;
                            setOtp(value);
                          }}
                          placeholder="······"
                        />
                        <MicButton
                          key={`login-voice-${voiceStage}-${manualEntry}`}
                          size="lg"
                          className="w-full"
                          showTranscript
                          showPrivacyNotice
                          forceEnabled
                          continuousConversation={interactionMode === 'voice' && voiceStage === 'otp'}
                          autoStart={interactionMode === 'voice' && voicePromptReady}
                          idleTimeoutMs={15_000}
                          onPartial={text => setDigitPreview(captureDigits(text))}
                          onResult={handleLoginVoice}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setManualEntry(false);
                            setDigitPreview('');
                            setPhone('');
                            phoneDigitsRef.current = '';
                            setOtpSent(false);
                            setVoiceStage('phone');
                            setVoicePromptReady(false);
                            otpDigitsRef.current = '';
                            setOtp('');
                            setNotice('');
                          }}
                          className="text-[0.8125rem] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
                        >
                          {t('login.changeNumber')}
                        </button>
                        <button
                          type="button"
                          onClick={sendOtp}
                          disabled={secondsLeft > 0 || busy}
                          className="text-[0.8125rem] font-medium text-sanction underline-offset-4 hover:underline disabled:text-ink-4 disabled:no-underline"
                        >
                          {secondsLeft > 0
                            ? t('login.resendIn', { seconds: secondsLeft })
                            : t('login.resend')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <Input
                    label={t('login.emailLabel')}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailLabel')}
                  />
                  <div className="relative">
                    <Input
                      label={t('login.passwordLabel')}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={togglePasswordVisibility}
                      className="absolute right-3 top-[34px] text-ink-3 hover:text-ink transition-colors"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="flex justify-end gap-3">
                    {!isRegister && <button
                      type="button"
                      onClick={() => {
                        setResetStage('request');
                        setError('');
                        setNotice('');
                        setPassword('');
                      }}
                      className="text-[0.8125rem] text-ink-2 underline-offset-4 hover:underline"
                    >
                      {t('login.forgotPassword')}
                    </button>}
                  </div>
                </>
              )}

              {notice && !error && (
                <p className="rounded-md border border-sanction-edge bg-sanction-tint px-3 py-2 text-[0.8125rem] text-sanction">
                  {notice}
                </p>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-seal-edge bg-seal-tint px-3 py-2 text-[0.8125rem] text-seal"
                >
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={busy || !!digitPreview}>
                {busy
                  ? t('common.working')
                  : resetStage === 'request'
                  ? t('login.sendResetLink')
                  : resetStage === 'confirm'
                  ? t('login.setNewPassword')
                  : method === 'password'
                    ? (isRegister ? t('login.createAccountBtn') : t('common.signIn'))
                    : (otpSent ? (isRegister ? t('login.createAccountBtn') : t('common.signIn')) : t('login.sendCode'))}
                {!busy && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            <p className="mt-6 text-[0.8125rem] leading-relaxed text-ink-3">{t('login.privacy')}</p>

            <p className="mt-5 text-center text-[0.875rem] text-ink-2">
              {isRegister ? (
                <Link to="/login" state={{ from, assistantHandoff }} className="font-semibold text-sanction underline-offset-4 hover:underline">
                  {t('login.haveAccountSignIn')}
                </Link>
              ) : (
                <Link to="/signup" state={{ from, assistantHandoff }} className="font-semibold text-sanction underline-offset-4 hover:underline">
                  {t('login.noAccountCreate')}
                </Link>
              )}
            </p>

            <Link
              to="/"
              className="mt-8 inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2 hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('common.backHome')}
            </Link>
          </div>
        </div>
      </div>

      {/* ---- What an account adds ---- */}
      <aside className="hidden border-l border-rule bg-sanction-tint/35 px-10 lg:flex lg:flex-col lg:justify-center lg:px-12">
        <p className="register mb-2">{t('login.asideEyebrow')}</p>
        <h2 className="font-display text-xl font-semibold leading-snug tracking-[-0.015em]">
          {t('login.asideTitle')}
        </h2>

        <ul className="mt-8 space-y-6">
          {ACCOUNT_ADDS.map(({ icon: Icon, key }) => (
            <li key={key} className="flex gap-3.5">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-rule bg-surface-sunk text-ink-3">
                <Icon className="h-4 w-4" strokeWidth={1.7} />
              </span>
              <p className="text-[0.9375rem] leading-relaxed text-ink-2">{t(`login.${key}`)}</p>
            </li>
          ))}
        </ul>

        <p className="hair-top mt-10 pt-6 text-[0.8125rem] leading-relaxed text-ink-3">
          {t('login.asideFoot')}
        </p>
      </aside>
      </div>
    </div>
  );
};

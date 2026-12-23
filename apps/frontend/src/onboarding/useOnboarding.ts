import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CitizenProfile } from '@bharatassist/shared-types';
import { apiClient } from '../api/client';
import { PROFILE_QUERY_KEY } from '../hooks/useCitizenProfile';
import { ONBOARDING_STEPS } from './questions';

/** Set once someone chooses "fill this in later", so they are asked once. */
export const ONBOARDING_SKIPPED_KEY = 'bharatassist_onboarding_skipped';

export const markOnboardingSkipped = (): void => {
  try {
    localStorage.setItem(ONBOARDING_SKIPPED_KEY, '1');
  } catch {
    /* A device that refuses storage just gets asked again. Not worth failing. */
  }
};

export const wasOnboardingSkipped = (): boolean => {
  try {
    return localStorage.getItem(ONBOARDING_SKIPPED_KEY) === '1';
  } catch {
    return false;
  }
};

type Answers = Partial<Record<string, string | number>>;
type View = 'question' | 'stateOnly' | 'review' | 'edit';
interface WizardPosition {
  index: number;
  depth: number;
  view: View;
  startKey: string;
}

/**
 * The wizard's state and its one side effect.
 *
 * Answers are held here and written **once**, at the end, through the same
 * `PUT /profile` the profile screen uses — there is no second way to save a
 * citizen profile in this codebase. Saving per step would leave half-filled
 * profiles behind every abandoned run.
 */
export function useOnboarding(initialStepIndex = 0) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  // Keep answers in memory. History only contains the position in this run,
  // so a reload cannot open an empty review or skip the required state.
  const startKey = useRef(location.key).current;
  const initialIndex = useRef(initialStepIndex).current;
  const { wizard, ...routeState } = (location.state ?? {}) as {
    wizard?: WizardPosition;
    from?: string;
    assistantHandoff?: unknown;
  };
  const { index, depth, view } = wizard?.startKey === startKey
    ? wizard
    : { index: initialIndex, depth: 0, view: 'question' };
  const [answers, setAnswers] = useState<Answers>({});

  const steps = ONBOARDING_STEPS;
  const step = steps[index];
  const isLast = index === steps.length - 1;

  const setAnswer = useCallback((stepId: string, value: string | number | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (value === undefined || value === '') delete next[stepId];
      else next[stepId] = value;
      return next;
    });
  }, []);

  const answered = step ? answers[step.id] : undefined;
  const canAdvance = !step?.required || answered !== undefined;

  const goToStep = (target: number, nextView: View = 'question', replace = false) => {
    if (target < 0 || target >= steps.length) return;
    const position: WizardPosition = {
      index: target, depth: replace ? depth : depth + 1, view: nextView, startKey
    };
    navigate(location.pathname + location.search, {
      replace, state: { ...routeState, wizard: position }
    });
  };
  const next = () => goToStep(index + 1);
  const back = () => {
    if (depth > 0) navigate(-1);
    else if (index > 0) goToStep(index - 1, 'question', true);
    else navigate('/', { replace: true });
  };

  // Replace the first question on completion so Back does not reopen the draft.
  const exiting = useRef(false);
  const leave = () => {
    if (depth > 0) {
      exiting.current = true;
      navigate(-depth);
    } else {
      navigate(routeState.from || '/dashboard', { replace: true, state: routeState });
    }
  };
  useLayoutEffect(() => {
    if (exiting.current && depth === 0) {
      exiting.current = false;
      leave();
    }
  }, [depth]);

  const applyExtractedProfile = useCallback(
    (profile: Partial<CitizenProfile>) => {
      const extracted: Answers = {};
      for (const definition of steps) {
        if (!definition.field) continue;
        const value = profile[definition.field];
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          extracted[definition.id] = typeof value === 'boolean' ? String(value) : value;
        }
      }
      setAnswers((previous) => ({ ...previous, ...extracted }));
    },
    [steps]
  );

  /** Answers mapped onto the profile shape the API expects. */
  const profileDraft = useMemo(() => {
    const draft: Partial<CitizenProfile> = {};
    for (const definition of steps) {
      if (!definition.field) continue;
      const value = answers[definition.id];
      if (value === undefined || value === '') continue;
      (draft as Record<string, unknown>)[definition.field] =
        definition.kind === 'number'
          ? Number(value)
          : definition.field === 'parentIncomeTaxPayer'
            ? value === 'true'
            : value;
    }
    return draft;
  }, [answers, steps]);

  const save = useMutation({
    mutationFn: async () => {
      const res = await apiClient.put('/profile', profileDraft);
      return res.data?.data as CitizenProfile;
    },
    onSuccess: (saved) => {
      /*
       * Write the saved profile straight into the cache rather than
       * invalidating it.
       *
       * Invalidating looks equivalent and is not: it leaves the previous
       * value — `null`, because this citizen had no profile a moment ago —
       * in place while the refetch is in flight. The onboarding gate reads
       * that cache to decide whether someone still needs to be asked, so
       * for the width of one request it saw "no profile" and bounced the
       * citizen straight back to the questions they had just answered.
       *
       * The PUT response *is* the new profile, so there is nothing to go
       * and fetch: seeding it is both correct and one request cheaper.
       */
      queryClient.setQueryData(PROFILE_QUERY_KEY, saved);

      // Recommendations, though, were computed against an empty profile and
      // genuinely have to be asked for again.
      void queryClient.invalidateQueries({ queryKey: ['dashboard-recommendations'] });
    }
  });

  return {
    steps,
    step,
    index,
    total: steps.length,
    isLast,
    answers,
    answered,
    canAdvance,
    setAnswer,
    back,
    next,
    goToStep,
    view,
    leave,
    applyExtractedProfile,
    save,
    profileDraft
  };
}

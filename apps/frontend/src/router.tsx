import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import { toast } from './components/ui/use-toast';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { RequireAuth } from './auth/RequireAuth';
import { lazyWithRetry } from './lib/lazyWithRetry';
import { OnboardingGate } from './onboarding';
import { useAuth } from './auth/AuthContext';
import { useCitizenProfile } from './hooks/useCitizenProfile';
import { wasOnboardingSkipped } from './onboarding/useOnboarding';

// Public entry points and onboarding stay outside the shell, so each gets
// its own Suspense boundary rather than sharing AppShell's.
const LandingPage = lazyWithRetry(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));

function GuestOnly({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const notified = useRef(false);
  useEffect(() => {
    if (isAuthenticated && location.pathname === '/signup' && !notified.current) {
      notified.current = true;
      toast({ description: t('login.alreadySignedIn') });
    }
  }, [isAuthenticated, location.pathname, t]);
  const requested = (location.state as { from?: string } | null)?.from;
  const destination = requested && requested.startsWith('/') && !requested.startsWith('//') && !/^\/(login|signup)(?:[/?#]|$)/.test(requested)
    ? requested
    : '/dashboard';

  return isAuthenticated ? <Navigate to={destination} replace state={location.state} /> : <>{children}</>;
}
const OnboardingPage = lazyWithRetry(() => import('./onboarding').then((m) => ({ default: m.OnboardingPage })));
const AiOnboardingPage = lazyWithRetry(() =>
  import('./onboarding').then((m) => ({ default: m.AiOnboardingPage }))
);

// Everything behind the shell is lazy too — AppShell wraps its <Outlet />
// in its own Suspense, so these only need to be split, not individually
// wrapped.
const DashboardPage = lazyWithRetry(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SearchPage = lazyWithRetry(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const CategoriesPage = lazyWithRetry(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const CategorySchemeListPage = lazyWithRetry(() =>
  import('./pages/CategorySchemeListPage').then((m) => ({ default: m.CategorySchemeListPage }))
);
const SchemeDetailsPage = lazyWithRetry(() =>
  import('./pages/SchemeDetailsPage').then((m) => ({ default: m.SchemeDetailsPage }))
);
const SavedSchemesPage = lazyWithRetry(() =>
  import('./pages/SavedSchemesPage').then((m) => ({ default: m.SavedSchemesPage }))
);
const ChecklistPage = lazyWithRetry(() =>
  import('./pages/ChecklistPage').then((m) => ({ default: m.ChecklistPage }))
);
const EligibilityCheckerPage = lazyWithRetry(() =>
  import('./pages/EligibilityCheckerPage').then((m) => ({ default: m.EligibilityCheckerPage }))
);
const CompareSchemesPage = lazyWithRetry(() =>
  import('./pages/CompareSchemesPage').then((m) => ({ default: m.CompareSchemesPage }))
);
const AssistantPage = lazyWithRetry(() =>
  import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage }))
);
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazyWithRetry(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const NotFoundPage = lazyWithRetry(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function RouteFallback() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center" role="status" aria-label={t('common.loading')}>
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  );
}

function AssistantContinuation() {
  const location = useLocation();
  const { data: profile, isFetched, isLoading } = useCitizenProfile();
  const state = location.state as { assistantHandoff?: unknown } | null;
  if (isLoading || !isFetched) return <RouteFallback />;

  const needsProfile = profile === null && !wasOnboardingSkipped();
  return (
    <Navigate
      to={needsProfile ? '/welcome/ai' : '/assistant'}
      replace
      state={needsProfile
        ? { from: '/assistant', assistantHandoff: state?.assistantHandoff }
        : { assistantHandoff: state?.assistantHandoff }}
    />
  );
}

/** First-time citizens enter the language-first accessible onboarding flow. */
function VoiceFirstWelcomeRedirect() {
  const location = useLocation();
  return <Navigate to="/welcome/ai" replace state={location.state} />;
}

export const router = createBrowserRouter([
  // Public surfaces carry their own header and footer.
  {
    path: '/',
    element: (
      <Suspense fallback={<RouteFallback />}>
        <LandingPage />
      </Suspense>
    )
  },
  {
    path: '/login',
    element: (
      <GuestOnly>
        <Suspense fallback={<RouteFallback />}>
          <LoginPage mode="signin" />
        </Suspense>
      </GuestOnly>
    )
  },
  {
    path: '/signup',
    element: (
      <GuestOnly>
        <Suspense fallback={<RouteFallback />}>
          <LoginPage mode="signup" />
        </Suspense>
      </GuestOnly>
    )
  },

  /*
   * The questions asked on first arrival. Signed in, but deliberately
   * outside the shell and onboarding gate so the accessible flow gets the
   * whole screen and the gate cannot redirect for ever.
   */
  {
    path: '/welcome',
    element: (
      <RequireAuth>
        <VoiceFirstWelcomeRedirect />
      </RequireAuth>
    )
  },
  {
    path: '/welcome/manual',
    element: (
      <RequireAuth>
        <Suspense fallback={<RouteFallback />}>
          <OnboardingPage />
        </Suspense>
      </RequireAuth>
    )
  },
  {
    path: '/welcome/ai',
    element: (
      <RequireAuth>
        <Suspense fallback={<RouteFallback />}>
          <AiOnboardingPage />
        </Suspense>
      </RequireAuth>
    )
  },
  {
    path: '/assistant/continue',
    element: (
      <RequireAuth>
        <AssistantContinuation />
      </RequireAuth>
    )
  },

  // Discovery is open to everyone. Accounts are needed only for saved work,
  // profile-specific recommendations, and personal records.
  {
    element: <AppShell />,
    children: [
      { path: '/search', element: <SearchPage /> },
      { path: '/categories', element: <CategoriesPage /> },
      { path: '/categories/:slug', element: <CategorySchemeListPage /> },
      { path: '/schemes/:idOrSlug', element: <SchemeDetailsPage /> },
      { path: '/assistant', element: <AssistantPage /> },
      {
        element: (
          <RequireAuth>
            <OnboardingGate>
              <Outlet />
            </OnboardingGate>
          </RequireAuth>
        ),
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/saved', element: <SavedSchemesPage /> },
          { path: '/eligibility', element: <EligibilityCheckerPage /> },
          { path: '/checklist', element: <ChecklistPage /> },
          { path: '/compare', element: <CompareSchemesPage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/settings', element: <SettingsPage /> }
        ]
      },
      { path: '*', element: <NotFoundPage /> }
    ]
  }
]);

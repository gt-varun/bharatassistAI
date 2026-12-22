import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { apiClient, clearAuthTokens } from '../api/client';
import '../i18n/config';
import { LoginPage } from './LoginPage';

const speechMock = vi.hoisted(() => ({ turns: 0, transcripts: [] as string[] }));

vi.mock('../voice', () => ({
  MicButton: ({ onResult, autoStart }: { onResult: (text: string) => void; autoStart?: boolean }) => (
    <button
      type="button"
      data-auto-start={autoStart ? 'yes' : 'no'}
      onClick={() => {
        onResult(speechMock.transcripts.shift() ?? (speechMock.turns++ === 0
          ? 'nine eight seven six five four three two one zero'
          : 'one two three four five six'));
      }}
    >
      Tap to speak
    </button>
  ),
  useSpeak: () => ({ say: vi.fn(() => Promise.resolve()), speaking: false, stop: vi.fn(), supported: true, toggle: vi.fn() })
}));

const makeSession = (user: Record<string, unknown>) => ({
  data: {
    success: true,
    data: {
      user: { _id: 'citizen-1', preferredLanguage: 'en', ...user },
      accessToken: 'access-token',
      refreshToken: 'refresh-token'
    }
  }
});

function renderLogin(path = '/login') {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage mode="signin" />} />
          <Route path="/signup" element={<LoginPage mode="signup" />} />
          <Route path="/dashboard" element={<p>Dashboard is ready</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('LoginPage happy paths', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    speechMock.turns = 0;
    speechMock.transcripts = [];
    clearAuthTokens();
    localStorage.removeItem('bharatassist_user');
    localStorage.removeItem('bharatassist_interaction_mode');
  });

  it('signs in with a registered phone and verified SMS code', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true, data: { message: 'OTP sent' } } } as any)
      .mockResolvedValueOnce(makeSession({ phone: '+919876543210' }) as any);

    renderLogin();
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenNthCalledWith(1, '/auth/send-otp', { phone: '9876543210' });
    expect(post).toHaveBeenNthCalledWith(2, '/auth/verify-otp', {
      phone: '9876543210',
      otp: '123456',
      intent: 'signin',
      preferredLanguage: 'en'
    });
  });

  it('creates an account by speaking the phone number and SMS code', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true, data: { message: 'OTP sent' } } } as any)
      .mockResolvedValueOnce(makeSession({ phone: '+919876543210' }) as any);

    renderLogin('/signup');
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    expect(screen.getByLabelText('Mobile number')).toHaveProperty('value', '9876543210');
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    await screen.findByLabelText('6-digit code');
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    expect(screen.getByLabelText('6-digit code')).toHaveProperty('value', '123456');
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenNthCalledWith(2, '/auth/verify-otp', {
      phone: '9876543210',
      otp: '123456',
      intent: 'signup',
      preferredLanguage: 'en'
    });
  });

  it('speaks a phone prompt and automatically listens when voice mode opens secure sign-in', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    renderLogin();

    const mic = await screen.findByRole('button', { name: 'Tap to speak' });
    expect(mic.getAttribute('data-auto-start')).toBe('yes');
  });

  it('guides a voice user through phone confirmation, code delivery, and spoken code verification', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    speechMock.transcripts = [
      'nine eight seven six five four three two one zero',
      'yes, send the code',
      'one two three four five six'
    ];
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true, data: { message: 'OTP sent' } } } as any)
      .mockResolvedValueOnce(makeSession({ phone: '+919876543210' }) as any);

    renderLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(await screen.findByLabelText('Mobile number')).toHaveProperty('value', '9876543210');

    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    await screen.findByLabelText('6-digit code');
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenNthCalledWith(1, '/auth/send-otp', { phone: '9876543210' });
    expect(post).toHaveBeenNthCalledWith(2, '/auth/verify-otp', {
      phone: '9876543210',
      otp: '123456',
      intent: 'signin',
      preferredLanguage: 'en'
    });
  });

  it('keeps listening and accumulates phone and OTP digits across natural speech pauses', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    speechMock.transcripts = [
      'nine eight', 'seven six five', 'four three two one zero',
      'yes, send the code', 'one two', 'three four', 'five six'
    ];
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true, data: { message: 'OTP sent' } } } as any)
      .mockResolvedValueOnce(makeSession({ phone: '+919876543210' }) as any);

    renderLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(await screen.findByText('2/10')).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(await screen.findByText('5/10')).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(await screen.findByLabelText('Mobile number')).toHaveProperty('value', '9876543210');

    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    await screen.findByLabelText('6-digit code');
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(screen.getByLabelText('6-digit code')).toHaveProperty('value', '12');
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    expect(screen.getByLabelText('6-digit code')).toHaveProperty('value', '1234');
    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenNthCalledWith(1, '/auth/send-otp', { phone: '9876543210' });
    expect(post).toHaveBeenNthCalledWith(2, '/auth/verify-otp', {
      phone: '9876543210', otp: '123456', intent: 'signin', preferredLanguage: 'en'
    });
  });

  it('registers by email and password, then continues into the app', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce(makeSession({ email: 'citizen@example.com' }) as any);

    renderLogin('/signup');
    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'citizen@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'safe-password-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenCalledWith('/auth/register', {
      email: 'citizen@example.com',
      password: 'safe-password-123',
      preferredLanguage: 'en'
    });
  });

  it('signs in with an existing email and password', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce(makeSession({ email: 'citizen@example.com' }) as any);

    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'citizen@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'safe-password-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Dashboard is ready')).toBeDefined();
    expect(post).toHaveBeenCalledWith('/auth/login', {
      email: 'citizen@example.com',
      password: 'safe-password-123',
      preferredLanguage: 'en'
    });
  });
});

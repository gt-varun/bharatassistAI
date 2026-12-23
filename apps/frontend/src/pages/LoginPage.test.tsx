import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { apiClient, clearAuthTokens } from '../api/client';
import '../i18n/config';
import { LoginPage } from './LoginPage';

const speechMock = vi.hoisted(() => ({ turns: 0, transcripts: [] as string[], say: vi.fn(async () => {}) }));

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
  useSpeak: () => ({ say: speechMock.say, speaking: false, stop: vi.fn(), supported: true, toggle: vi.fn() })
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
    speechMock.say.mockClear();
    speechMock.transcripts = [];
    clearAuthTokens();
    localStorage.removeItem('bharatassist_user');
    localStorage.removeItem('bharatassist_interaction_mode');
  });

  it.each([
    ['/login', 'ACCOUNT_NOT_FOUND', /No account was found/, 'Create account'],
    ['/signup', 'ACCOUNT_EXISTS', /An account already exists/, 'Pick up where you left off']
  ] as const)('redirects phone account mismatch from %s', async (path, code, message, heading) => {
    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true } } as any)
      .mockRejectedValueOnce({ response: { data: { error: { code } } } });
    renderLogin(path);
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: path === '/login' ? 'Sign in' : 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(message));
    expect(screen.getByRole('heading', { name: heading })).toBeDefined();
    expect(screen.getByLabelText('Mobile number')).toHaveProperty('value', '9876543210');
    expect(screen.queryByLabelText('6-digit code')).toBeNull();
    expect(speechMock.say).not.toHaveBeenCalled();
  });

  it.each([
    ['/login', 'ACCOUNT_NOT_FOUND', /No account was found/],
    ['/signup', 'USER_EXISTS', /An account already exists/]
  ] as const)('redirects email account mismatch from %s and clears the password', async (path, code, message) => {
    vi.spyOn(apiClient, 'post').mockRejectedValueOnce({ response: { data: { error: { code } } } });
    renderLogin(path);
    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'citizen@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password-test' } });
    fireEvent.click(screen.getByRole('button', { name: path === '/login' ? 'Sign in' : 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(message));
    expect(screen.getByLabelText('Email address')).toHaveProperty('value', 'citizen@example.com');
    expect(screen.getByLabelText('Password')).toHaveProperty('value', '');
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
    await waitFor(() => expect(mic.getAttribute('data-auto-start')).toBe('yes'));
    expect(speechMock.say).toHaveBeenCalledTimes(1);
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
    const spoken = 'nine, eight, seven, six, five, four, three, two, one, zero';
    await waitFor(() => expect(speechMock.say).toHaveBeenLastCalledWith(expect.stringContaining(spoken)));

    fireEvent.click(await screen.findByRole('button', { name: 'Tap to speak' }));
    await screen.findByLabelText('6-digit code');
    await waitFor(() => expect(speechMock.say).toHaveBeenLastCalledWith('6-digit code'));
    expect(speechMock.say).toHaveBeenCalledTimes(3);
    expect(speechMock.say).not.toHaveBeenCalledWith(expect.stringContaining('9876543210'));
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

  it('does not re-prompt while typing and reads a manually entered number as digits once', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { success: true } } as any);
    renderLogin();
    await waitFor(() => expect(speechMock.say).toHaveBeenCalledTimes(1));
    const phone = screen.getByLabelText('Mobile number');
    for (const value of ['7', '789', '7890123456']) fireEvent.change(phone, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByLabelText('6-digit code');
    await waitFor(() => expect(speechMock.say).toHaveBeenLastCalledWith(
      'We sent a 6-digit code to seven, eight, nine, zero, one, two, three, four, five, six.'
    ));
    expect(speechMock.say).toHaveBeenCalledTimes(2);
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

  it('allows switching from typing to speech and changing the number without sending an OTP', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    const post = vi.spyOn(apiClient, 'post');
    speechMock.transcripts = ['zero 123 four five six', 'not correct', '೭೮೯೦೧೨೩೪೫೬'];
    renderLogin();
    const phone = screen.getByLabelText('Mobile number');
    fireEvent.change(phone, { target: { value: '789' } });
    const speak = () => fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    speak();
    expect(phone).toHaveProperty('value', '7890123456');
    speak();
    expect(phone).toHaveProperty('value', '');
    speak();
    expect(phone).toHaveProperty('value', '7890123456');
    expect(post).not.toHaveBeenCalled();
    await waitFor(() => expect(speechMock.say).toHaveBeenLastCalledWith(
      expect.stringContaining('seven, eight, nine, zero, one, two, three, four, five, six')
    ));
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

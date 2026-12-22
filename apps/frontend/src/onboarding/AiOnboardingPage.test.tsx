import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AiOnboardingPage } from './AiOnboardingPage';
import { wasOnboardingSkipped } from './useOnboarding';
import { apiClient } from '../api/client';
import '../i18n/config';

const voiceState = vi.hoisted(() => ({ transcript: '', recognitionLanguage: undefined as string | undefined }));

vi.mock('../voice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../voice')>();
  return {
    ...actual,
    MicButton: ({ onResult, recognitionLanguage }: { onResult: (text: string) => void; recognitionLanguage?: string }) => {
      voiceState.recognitionLanguage = recognitionLanguage;
      return <button type="button" onClick={() => onResult(voiceState.transcript)}>Tap to speak</button>;
    },
    useSpeak: () => ({ say: vi.fn(), stop: vi.fn(), speaking: false })
  };
});

describe('AiOnboardingPage Component Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    voiceState.recognitionLanguage = undefined;
    voiceState.transcript = 'My name is Ramesh Kumar. I live in Madhya Pradesh. I am 20 and I am a student.';
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });
  });

  const renderComponent = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AiOnboardingPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  it('renders initial language question and options', async () => {
    renderComponent();

    expect(screen.getByText(/Register by speaking/i)).toBeDefined();
    expect(screen.getByText(/Which language should we speak with you\?/i)).toBeDefined();
    expect(screen.getAllByText(/English/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/हिन्दी/i)).toBeDefined();
  });

  it('selects language and advances to name question', async () => {
    renderComponent();

    const englishButton = screen.getByRole('button', { name: /English/i });
    fireEvent.click(englishButton);

    await waitFor(() => {
      expect(screen.getByText(/What should we call you\?/i)).toBeDefined();
    });
  });

  it('uses auto-detected speech for the initial spoken language choice', () => {
    renderComponent();
    expect(voiceState.recognitionLanguage).toBe('auto');
  });

  it('accepts a spoken confirmation and advances without requiring a button', async () => {
    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: /English/i }));
    await waitFor(() => expect(screen.getByText(/What should we call you\?/i)).toBeDefined());

    const input = screen.getByPlaceholderText(/Your name/i);
    fireEvent.change(input, { target: { value: 'Ramesh Kumar' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(screen.getByText(/We understood.*Ramesh Kumar/i)).toBeDefined());

    voiceState.transcript = 'Yes, that is correct';
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    await waitFor(() => expect(screen.getByText(/Which state do you live in\?/i)).toBeDefined());
  });

  it('treats a spoken correction as a rejection and keeps the current question open', async () => {
    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: /English/i }));
    await waitFor(() => expect(screen.getByText(/What should we call you\?/i)).toBeDefined());

    const input = screen.getByPlaceholderText(/Your name/i);
    fireEvent.change(input, { target: { value: 'Ramesh Kumar' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(screen.getByText(/We understood.*Ramesh Kumar/i)).toBeDefined());

    voiceState.transcript = 'No, that is wrong';
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    await waitFor(() => expect(screen.getByText(/What should we call you\?/i)).toBeDefined());
    expect(screen.queryByText(/Which state do you live in\?/i)).toBeNull();
  });

  it('enters name, presents confirmation step, and advances to state question on confirm', async () => {
    renderComponent();

    // 1. Language step
    fireEvent.click(screen.getByRole('button', { name: /English/i }));

    // 2. Name step
    await waitFor(() => {
      expect(screen.getByText(/What should we call you\?/i)).toBeDefined();
    });

    const input = screen.getByPlaceholderText(/Your name/i);
    fireEvent.change(input, { target: { value: 'Ramesh Kumar' } });
    fireEvent.submit(input.closest('form')!);

    // Confirmation interstitial step
    await waitFor(() => {
      expect(screen.getByText(/We understood.*Ramesh Kumar/i)).toBeDefined();
    });

    const confirmButton = screen.getByRole('button', { name: /Yes, correct/i });
    fireEvent.click(confirmButton);

    // 3. State step
    await waitFor(() => {
      expect(screen.getByText(/Which state do you live in\?/i)).toBeDefined();
    });
  });

  it('automatically extracts a spoken story and lets the citizen confirm profile save by voice', async () => {
    const spokenStory = voiceState.transcript;
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          profile: {
            fullName: 'Ramesh Kumar',
            currentState: 'Madhya Pradesh',
            age: 20,
            occupationCategory: 'student'
          },
          saved: false
        }
      }
    } as any);
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      data: { success: true, data: { currentState: 'Madhya Pradesh' } }
    } as any);

    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: /English/i }));
    await waitFor(() => expect(screen.getByText(/What should we call you\?/i)).toBeDefined());

    fireEvent.click(screen.getAllByRole('button', { name: 'Tap to speak' })[0]);

    await waitFor(() => expect(screen.getByText(/Here is what we understood/i)).toBeDefined());
    expect(screen.getByText('Ramesh Kumar')).toBeDefined();
    expect(screen.getByText('Madhya Pradesh')).toBeDefined();

    voiceState.transcript = 'Yes, save my details';
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/profile', {
      fullName: 'Ramesh Kumar',
      currentState: 'Madhya Pradesh',
      age: 20,
      occupationCategory: 'student'
    }));
    expect(post).toHaveBeenCalledWith('/profile/extract-story', {
      story: spokenStory,
      language: 'en'
    });
  });

  it('opens assisted support modal when Need help is clicked', async () => {
    renderComponent();

    const needHelpButton = screen.getAllByRole('button', { name: /Need help\?/i })[0];
    fireEvent.click(needHelpButton);

    await waitFor(() => {
      expect(screen.getByText(/Assisted Help & Support/i)).toBeDefined();
      expect(screen.getByText(/Nearby Common Service Centre/i)).toBeDefined();
      expect(screen.getByText(/Village Volunteer \/ Gram Panchayat/i)).toBeDefined();
    });

    const closeHelp = screen.getByRole('button', { name: /Back to conversation/i });
    fireEvent.click(closeHelp);

    await waitFor(() => {
      expect(screen.queryByText(/Assisted Help & Support/i)).toBeNull();
    });
  });

  it('still requires a state when the citizen skips optional onboarding questions', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      data: { success: true, data: { currentState: 'Madhya Pradesh' } }
    } as any);
    renderComponent();

    const skipButton = screen.getByRole('button', { name: /Continue with state only/i });
    fireEvent.click(skipButton);

    await waitFor(() => expect(screen.getByText(/Which state do you live in\?/i)).toBeDefined());
    expect(wasOnboardingSkipped()).toBe(false);

    fireEvent.change(screen.getByPlaceholderText(/Search your state/i), { target: { value: 'Madhya Pradesh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Madhya Pradesh' }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, correct/i }));
    await waitFor(() => expect(screen.getByText(/Here is what we understood/i)).toBeDefined());

    voiceState.transcript = 'Yes';
    fireEvent.click(screen.getByRole('button', { name: 'Tap to speak' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/profile', { currentState: 'Madhya Pradesh' }));
  });
});

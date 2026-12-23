import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AssistantPage } from './AssistantPage';
import { AuthProvider } from '../auth/AuthContext';
import { apiClient, clearAuthTokens } from '../api/client';
import i18n from '../i18n/config';

class FakeAssistantSpeechRecognition {
  onend?: () => void;
  start() {}
  stop() { this.onend?.(); }
}

const LocationProbe = () => <output data-testid="location-path">{useLocation().pathname}</output>;

describe('AssistantPage Component Tests', () => {
  let queryClient: QueryClient;

  beforeEach(async () => {
    vi.clearAllMocks();
    clearAuthTokens();
    await i18n.changeLanguage('en');
    localStorage.removeItem('bharatassist_interaction_mode');
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });
  });

  afterEach(() => {
    delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  const renderComponent = (initialEntries: any[] = ['/assistant']) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AssistantPage />
            <LocationProbe />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  it('renders page header and openers when conversation is empty', () => {
    renderComponent(['/assistant']);

    expect(screen.getByText(/Ask the assistant/i)).toBeDefined();
    expect(screen.getByText(/Ask it the way you would ask a person/i)).toBeDefined();
    expect(screen.getByText(/What does "domicile certificate" mean\?/i)).toBeDefined();
  });

  it('automatically opens the microphone in voice mode after the spoken welcome', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = FakeAssistantSpeechRecognition;
    renderComponent(['/assistant']);

    expect(screen.getByPlaceholderText(/Ask a question/i)).toBeDefined();
    await waitFor(() => expect(screen.getByRole('button', { name: /Listening/i })).toBeDefined());
  });

  it('restores a compact-widget conversation when opened as a full page', () => {
    renderComponent([{
      pathname: '/assistant',
      state: {
        assistantHandoff: {
          conversationId: 'continued-conversation',
          input: '',
          messages: [
            { id: 'user-1', role: 'user', text: 'Show education schemes' },
            { id: 'assistant-1', role: 'assistant', text: 'Here are some schemes.' }
          ]
        }
      }
    }]);

    expect(screen.getByText('Show education schemes')).toBeDefined();
    expect(screen.getByText('Here are some schemes.')).toBeDefined();
  });

  it('resumes listening in voice mode when a compact conversation opens full page', async () => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = FakeAssistantSpeechRecognition;
    renderComponent([{
      pathname: '/assistant',
      state: {
        assistantHandoff: {
          conversationId: 'continued-voice',
          input: '',
          messages: [{ id: 'assistant-1', role: 'assistant', text: 'Here are some schemes.' }]
        }
      }
    }]);

    await waitFor(() => expect(screen.getByRole('button', { name: /Listening/i })).toBeDefined());
  });

  it('offers a secure sign-in action for a guest asking for personal eligibility', async () => {
    const post = vi.spyOn(apiClient, 'post');
    renderComponent();
    const input = screen.getByPlaceholderText(/Ask a question about any government scheme/i);
    fireEvent.change(input, { target: { value: 'Am I eligible for education schemes?' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByText(/Sign in to keep your details/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /Sign in/i }).getAttribute('href')).toBe('/login');
    expect(post).not.toHaveBeenCalled();
  });

  it('answers a general Tamil education request without asking the guest to sign in', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          conversationId: 'tamil-education',
          message: { content: 'கல்வி தொடர்பான திட்டங்கள் இங்கே உள்ளன.', sourceSchemeIds: [] },
          sources: [],
          noMatch: false,
          intent: 'recommend'
        }
      }
    } as any);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { data: { matches: [] } } } as any);
    renderComponent();

    const input = screen.getByPlaceholderText(/Ask a question about any government scheme/i);
    fireEvent.change(input, { target: { value: 'எனக்கு கல்வி பற்றிய ஸ்கீமின் விவரங்கள் வேண்டும்' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByText('கல்வி தொடர்பான திட்டங்கள் இங்கே உள்ளன.')).toBeDefined();
    expect(post).toHaveBeenCalledWith('/assistant/message', expect.objectContaining({
      message: 'எனக்கு கல்வி பற்றிய ஸ்கீமின் விவரங்கள் வேண்டும்'
    }));
    expect(screen.queryByRole('link', { name: /Sign in/i })).toBeNull();
  });

  it('translates the current conversation in place when the selected language changes', async () => {
    vi.spyOn(apiClient, 'post').mockImplementation(async (url: string, body: any) => {
      if (url === '/assistant/message') {
        return {
          data: {
            success: true,
            data: {
              conversationId: 'same-conversation',
              message: { content: 'Here are the schemes.', sourceSchemeIds: [] },
              sources: [], noMatch: false, intent: 'recommend'
            }
          }
        } as any;
      }
      if (url === '/translate') {
        return { data: { data: { translations: body.texts.map((text: string) => `ಕನ್ನಡ: ${text}`) } } } as any;
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    renderComponent();
    const input = screen.getByPlaceholderText(/Ask a question about any government scheme/i);
    fireEvent.change(input, { target: { value: 'Show education schemes' } });
    fireEvent.submit(input.closest('form')!);
    await screen.findByText('Here are the schemes.');

    await i18n.changeLanguage('kn');

    expect(await screen.findByText('ಕನ್ನಡ: Show education schemes')).toBeDefined();
    expect(screen.getByText('ಕನ್ನಡ: Here are the schemes.')).toBeDefined();
    expect(screen.getAllByRole('listitem').length).toBe(2);
    await i18n.changeLanguage('en');
  });

  it('sends question on opener click and displays grounded AI response with sources', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          conversationId: 'conv-456',
          message: {
            content: 'A domicile certificate proves that an applicant resides in a particular state.',
            sourceSchemeIds: ['karnataka-vidyasiri-scholarship']
          },
          sources: [
            {
              id: 'karnataka-vidyasiri-scholarship',
              slug: 'karnataka-vidyasiri-scholarship',
              name: 'Karnataka Vidyasiri Scholarship'
            }
          ],
          noMatch: false,
          intent: 'definition_query'
        }
      }
    } as any);

    renderComponent(['/assistant']);

    const opener = screen.getByText(/What does "domicile certificate" mean\?/i);
    fireEvent.click(opener);

    await waitFor(() => {
      expect(screen.getByText(/A domicile certificate proves that an applicant/i)).toBeDefined();
      expect(screen.getByText(/Karnataka Vidyasiri Scholarship/i)).toBeDefined();
    });
  });

  it('displays distinct no-match banner when query matches no verified scheme', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          conversationId: 'conv-789',
          message: {
            content: 'We could not find any verified government scheme matching your query.',
            sourceSchemeIds: []
          },
          sources: [],
          noMatch: true,
          intent: 'unknown_scheme'
        }
      }
    } as any);

    renderComponent(['/assistant']);

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Is there a scheme for buying spaceships?' } });
    fireEvent.submit(textarea.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/No matching verified scheme found/i)).toBeDefined();
      expect(screen.getByText(/I couldn't find a verified scheme that matches this yet/i)).toBeDefined();
    });
  });

  it('shows grounded central scheme cards for a guest recommendation query', async () => {
    const scheme = {
      _id: 'scheme-girl-1',
      name: 'Girl Student Scholarship',
      slug: 'girl-student-scholarship',
      level: 'central',
      state: null,
      status: 'open',
      dataReviewStatus: 'verified',
      lastVerifiedAt: '2026-01-01T00:00:00.000Z',
      shortDescription: 'Support for eligible girl students.',
      fullDescription: 'Support for eligible girl students.',
      benefitSummary: '₹10,000',
      targetSegments: ['student', 'women'],
      translations: {},
      requiredDocuments: [],
      commonMistakes: [],
      eligibilityRules: {}
    };
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          conversationId: null,
          message: { content: 'These central schemes may fit girls. Tell me your state for state schemes.', sourceSchemeIds: ['scheme-girl-1'] },
          sources: [{ id: 'scheme-girl-1', slug: 'girl-student-scholarship', name: scheme.name }],
          noMatch: false,
          intent: 'recommend'
        }
      }
    } as any);
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { success: true, data: { matches: [{ scheme, status: 'partially_eligible', missingRequirements: ['Age is required'] }] } }
    } as any);

    renderComponent(['/assistant']);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'What schemes are suitable for girls?' } });
    fireEvent.submit(textarea.closest('form')!);

    expect((await screen.findAllByRole('link', { name: 'Girl Student Scholarship' })).length).toBeGreaterThan(1);
    expect(get).toHaveBeenCalledWith('/eligibility/matches', {
      params: { q: 'What schemes are suitable for girls?', lang: 'en', limit: 30 }
    });
  });

  it('keeps the assistant answer when the scheme match request fails', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { success: true, data: { conversationId: null, message: { content: 'I found education schemes.', sourceSchemeIds: [] }, sources: [], noMatch: false, intent: 'recommend' } }
    } as any);
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(new Error('catalogue unavailable'));
    renderComponent(['/assistant']);
    const textarea = screen.getByPlaceholderText(/Ask a question about any government scheme/i);
    fireEvent.change(textarea, { target: { value: 'Show education schemes' } });
    fireEvent.submit(textarea.closest('form')!);
    expect(await screen.findByText('I found education schemes.')).toBeDefined();
  });

  it('does not show eligibility cards when the grounded assistant search returned no schemes', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { success: true, data: { conversationId: null, message: { content: 'No matching scheme was found.', sourceSchemeIds: [] }, sources: [], noMatch: true, intent: 'recommend' } }
    } as any);
    const get = vi.spyOn(apiClient, 'get');
    renderComponent(['/assistant']);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Show schemes for Tamil Nadu' } });
    fireEvent.submit(textarea.closest('form')!);

    await waitFor(() => expect(post).toHaveBeenCalledOnce());
    expect(get).not.toHaveBeenCalled();
  });

  it('translates the assistant answer and scheme names to the selected language', async () => {
    await i18n.changeLanguage('kn');
    const post = vi.spyOn(apiClient, 'post').mockImplementation(async (url: string, body: any) => {
      if (url === '/assistant/message') {
        return { data: { success: true, data: {
          conversationId: null,
          message: { content: 'I found matching schemes.', sourceSchemeIds: ['scheme-kn'] },
          sources: [{ id: 'scheme-kn', slug: 'scheme-kn', name: 'Example Scheme' }],
          noMatch: false,
          intent: 'recommend'
        } } } as any;
      }
      if (url === '/translate') {
        return { data: { success: true, data: { translations: (body.texts as string[]).map((text) => text === 'I found matching schemes.' ? 'ಹೊಂದುವ ಯೋಜನೆಗಳು ಸಿಕ್ಕಿವೆ.' : 'ಉದಾಹರಣೆ ಯೋಜನೆ') } } } as any;
      }
      throw new Error(`Unexpected endpoint ${url}`);
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { success: true, data: { matches: [] } } } as any);

    renderComponent(['/assistant']);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Show schemes for Tamil Nadu' } });
    fireEvent.submit(textarea.closest('form')!);

    expect(await screen.findByText('ಹೊಂದುವ ಯೋಜನೆಗಳು ಸಿಕ್ಕಿವೆ.')).toBeDefined();
    expect(await screen.findByRole('link', { name: 'ಉದಾಹರಣೆ ಯೋಜನೆ' })).toBeDefined();
    expect(post).toHaveBeenCalledWith('/translate', expect.objectContaining({ targetLang: 'kn' }));
  });

  it('opens the first displayed scheme when asked by its position', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { success: true, data: {
        conversationId: null,
        message: { content: 'I found matching schemes.', sourceSchemeIds: ['scheme-first', 'scheme-second'] },
        sources: [
          { id: 'scheme-first', slug: 'scheme-first', name: 'First Scheme' },
          { id: 'scheme-second', slug: 'scheme-second', name: 'Second Scheme' }
        ],
        noMatch: false,
        intent: 'recommend'
      } }
    } as any);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { success: true, data: { matches: [] } } } as any);
    renderComponent(['/assistant']);

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Show schemes for Tamil Nadu' } });
    fireEvent.submit(textarea.closest('form')!);
    expect(await screen.findByRole('link', { name: 'First Scheme' })).toBeDefined();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Open the first scheme displayed' } });
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    await waitFor(() => expect(screen.getByTestId('location-path').textContent).toBe('/schemes/scheme-first'));
  });

  it('automatically requests a simple explanation when the scheme action opens the assistant', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          conversationId: null,
          message: { content: 'This scholarship helps eligible students pay for their education.', sourceSchemeIds: ['karnataka-vidyasiri-scholarship'] },
          sources: [{ id: 'karnataka-vidyasiri-scholarship', slug: 'karnataka-vidyasiri-scholarship', name: 'Karnataka Vidyasiri Scholarship' }],
          noMatch: false,
          intent: 'scheme_inquiry'
        }
      }
    } as any);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { success: true, data: { name: 'Karnataka Vidyasiri Scholarship', slug: 'karnataka-vidyasiri-scholarship' } }
    } as any);

    renderComponent(['/assistant?scheme=karnataka-vidyasiri-scholarship&explain=1']);

    expect(await screen.findByText(/This scholarship helps eligible students/i)).toBeDefined();
    expect(post).toHaveBeenCalledWith('/assistant/message', expect.objectContaining({
      schemeId: 'karnataka-vidyasiri-scholarship',
      message: expect.stringContaining('simple everyday language')
    }));
  });

  it('renders scoped scheme notification banner when scheme param is provided', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          name: 'Karnataka Vidyasiri Scholarship',
          slug: 'karnataka-vidyasiri-scholarship'
        }
      }
    } as any);

    renderComponent(['/assistant?scheme=karnataka-vidyasiri-scholarship']);

    await waitFor(() => {
      expect(screen.getByText(/Answering about/i)).toBeDefined();
      expect(screen.getByText(/Karnataka Vidyasiri Scholarship/i)).toBeDefined();
    });
  });
});

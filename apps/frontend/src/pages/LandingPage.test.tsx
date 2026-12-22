import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from './LandingPage';
import { AuthProvider } from '../auth/AuthContext';
import { apiClient } from '../api/client';
import '../i18n/config';

describe('LandingPage Component Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });
  });

  const renderWithProviders = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <LandingPage />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  const mockCategoriesData = {
    segments: { student: 12, farmer: 8, women: 15 },
    levels: { central: 10, state: 25 },
    states: { Karnataka: 15, Maharashtra: 10 }
  };

  const mockRecentSchemes = [
    {
      _id: '665f1a2b3c4d5e6f7a8b9001',
      name: 'PM-KISAN Samman Nidhi',
      slug: 'pm-kisan-samman-nidhi',
      department: 'Ministry of Agriculture',
      level: 'central',
      state: null,
      shortDescription: 'Income support for farmers',
      benefitType: 'cash',
      benefitSummary: '₹6,000 per year',
      status: 'open',
      lastVerifiedAt: '2026-08-01T00:00:00.000Z'
    }
  ];

  it('renders the refreshed hero, search, and primary call-to-actions', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/schemes/categories')) {
        return { data: { success: true, data: mockCategoriesData } };
      }
      if (url.includes('/schemes')) {
        return { data: { success: true, data: mockRecentSchemes } };
      }
      return { data: { success: true, data: [] } };
    });

    renderWithProviders();

    // Value proposition hero title
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Your personal guide to government schemes/i);

    // Primary search action
    expect(screen.getAllByRole('button', { name: /Find schemes/i }).length).toBeGreaterThan(0);

    expect(screen.getByRole('button', { name: /Check your eligibility/i })).toBeDefined();
  });

  it('renders recent schemes and audience shortcut tiles', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/schemes/categories')) {
        return { data: { success: true, data: mockCategoriesData } };
      }
      if (url.includes('/schemes')) {
        return { data: { success: true, data: mockRecentSchemes } };
      }
      return { data: { success: true, data: [] } };
    });

    renderWithProviders();

    await waitFor(() => {
      expect(screen.getByText('PM-KISAN Samman Nidhi')).toBeDefined();
    });

    expect(screen.getByRole('button', { name: /Student/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Farmer/i })).toBeDefined();
  });

  it('opens quick match dialog when 3 questions button is clicked', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async () => ({
      data: { success: true, data: [] }
    }));

    renderWithProviders();

    fireEvent.click(screen.getByRole('button', { name: /Check your eligibility/i }));

    await waitFor(() => {
      expect(screen.getByText(/Which state do you live in\?/i)).toBeDefined();
    });
  });
});

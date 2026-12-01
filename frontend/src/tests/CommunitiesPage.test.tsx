import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CommunitiesPage } from '../pages/CommunitiesPage';
import { communityService } from '../services/communityService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { Community } from '../types/community';

vi.mock('../services/communityService', () => ({
  communityService: {
    listMyCommunitiesPage: vi.fn(),
    joinCommunity: vi.fn(),
  },
}));

const mockUser = {
  id: 'user-b',
  username: 'student_b',
  name: 'Student B',
  email: 'b@uni.edu',
  status: 'ACTIVE' as const,
  lifetimePoints: 50,
  createdAt: '2026-10-30T10:00:00Z',
};

const mockAuthContext: AuthContextType = {
  user: mockUser,
  isAuthenticated: true,
  isLoading: false,
  error: null,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateUser: vi.fn(),
  clearError: vi.fn(),
};

const mockCommunityList: Community[] = [
  {
    id: 'comm-1',
    name: 'Grupo de Física 1',
    description: 'Resolução de exercícios semanais',
    visibility: 'PUBLIC',
    ownerId: 'user-a',
    rankingType: 'WEEKLY',
    timezone: 'UTC',
    membersCount: 4,
    currentUserRole: 'MEMBER',
    createdAt: '2026-10-30T10:00:00Z',
  },
  {
    id: 'comm-2',
    name: 'Algoritmos Avançados',
    description: 'Estudos de grafos e programação dinâmica',
    visibility: 'PUBLIC',
    ownerId: 'user-b',
    rankingType: 'WEEKLY',
    timezone: 'UTC',
    membersCount: 5,
    currentUserRole: 'OWNER',
    createdAt: '2026-10-30T10:00:00Z',
  },
];

const renderPage = () => {
  return render(
    <BrowserRouter>
      <AuthContext.Provider value={mockAuthContext}>
        <CommunitiesPage />
      </AuthContext.Provider>
    </BrowserRouter>
  );
};

describe('CommunitiesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders user communities from listMyCommunitiesPage and explore link in header', async () => {
    vi.mocked(communityService.listMyCommunitiesPage).mockResolvedValue({
      content: mockCommunityList,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });

    renderPage();

    expect(screen.getByText(/comunidades acadêmicas/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /criar comunidade/i })).toBeInTheDocument();

    const exploreLink = screen.getByRole('link', { name: /explorar novas comunidades/i });
    expect(exploreLink).toBeInTheDocument();
    expect(exploreLink).toHaveAttribute('href', '/explore');

    await waitFor(() => {
      expect(communityService.listMyCommunitiesPage).toHaveBeenCalledWith(undefined);
      expect(screen.getByText('Grupo de Física 1')).toBeInTheDocument();
      expect(screen.getByText('Algoritmos Avançados')).toBeInTheDocument();
    });

    expect(screen.getByText('Membro')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });

  it('searches within user communities when search form is submitted', async () => {
    vi.mocked(communityService.listMyCommunitiesPage).mockResolvedValue({
      content: [mockCommunityList[1]],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Algoritmos Avançados')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/buscar nas suas comunidades/i);
    fireEvent.change(input, { target: { value: 'Algoritmos' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(communityService.listMyCommunitiesPage).toHaveBeenCalledWith('Algoritmos');
    });
  });

  it('renders empty state with explorar novas comunidades link when user has no communities', async () => {
    vi.mocked(communityService.listMyCommunitiesPage).mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/nenhuma comunidade encontrada/i)).toBeInTheDocument();
    });

    const exploreLinks = screen.getAllByRole('link', { name: /explorar novas comunidades/i });
    expect(exploreLinks.length).toBeGreaterThanOrEqual(2);
    exploreLinks.forEach((link) => {
      expect(link).toHaveAttribute('href', '/explore');
    });
  });

  it('renders community profile photo and banner when present and falls back cleanly when absent', async () => {
    vi.mocked(communityService.listMyCommunitiesPage).mockResolvedValue({
      content: [
        {
          ...mockCommunityList[0],
          imageUrl: 'https://example.com/fisica-photo.webp',
          bannerUrl: 'https://example.com/fisica-banner.webp',
        },
        {
          ...mockCommunityList[1],
          imageUrl: null,
          bannerUrl: null,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Grupo de Física 1')).toBeInTheDocument();
      expect(screen.getByText('Algoritmos Avançados')).toBeInTheDocument();
    });

    const photoImg = screen.getByAltText('Foto de Grupo de Física 1') as HTMLImageElement;
    expect(photoImg).toHaveAttribute('src', 'https://example.com/fisica-photo.webp');

    const bannerImg = screen.getByAltText('Banner de Grupo de Física 1') as HTMLImageElement;
    expect(bannerImg).toHaveAttribute('src', 'https://example.com/fisica-banner.webp');

    expect(screen.queryByAltText('Foto de Algoritmos Avançados')).not.toBeInTheDocument();
    expect(screen.queryByAltText('Banner de Algoritmos Avançados')).not.toBeInTheDocument();
  });
});

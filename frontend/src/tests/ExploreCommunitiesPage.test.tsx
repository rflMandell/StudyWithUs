import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExploreCommunitiesPage } from '../pages/ExploreCommunitiesPage';
import { communityService } from '../services/communityService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { Community } from '../types/community';

vi.mock('../services/communityService', () => ({
  communityService: {
    listCommunities: vi.fn(),
    joinCommunity: vi.fn(),
    requestJoin: vi.fn(),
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

const mockCommunities: Community[] = [
  {
    id: 'comm-pub',
    name: 'Cálculo I',
    description: 'Limites e derivadas',
    visibility: 'PUBLIC',
    ownerId: 'user-a',
    rankingType: 'WEEKLY',
    timezone: 'UTC',
    membersCount: 12,
    currentUserRole: null,
    createdAt: '2026-10-30T10:00:00Z',
  },
  {
    id: 'comm-priv',
    name: 'Maratona de Programação',
    description: 'Treinos fechados',
    visibility: 'PRIVATE',
    ownerId: 'user-c',
    rankingType: 'MONTHLY',
    timezone: 'UTC',
    membersCount: 8,
    currentUserRole: null,
    createdAt: '2026-10-30T10:00:00Z',
  },
  {
    id: 'comm-member',
    name: 'Banco de Dados',
    description: 'SQL e modelagem',
    visibility: 'PUBLIC',
    ownerId: 'user-b',
    rankingType: 'ALL_TIME',
    timezone: 'UTC',
    membersCount: 20,
    currentUserRole: 'OWNER',
    createdAt: '2026-10-30T10:00:00Z',
  },
];

const renderExplorePage = () => {
  return render(
    <BrowserRouter>
      <AuthContext.Provider value={mockAuthContext}>
        <ExploreCommunitiesPage />
      </AuthContext.Provider>
    </BrowserRouter>
  );
};

describe('ExploreCommunitiesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(communityService.listCommunities).mockResolvedValue({
      content: mockCommunities,
      page: 0,
      size: 12,
      totalElements: 3,
      totalPages: 1,
      hasNext: false,
    });
  });

  it('lists all communities on initial load', async () => {
    renderExplorePage();

    expect(screen.getByRole('heading', { name: /explorar comunidades/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenCalledWith({
        search: undefined,
        visibility: 'ALL',
        membership: 'ALL',
        rankingType: 'ALL',
        sort: 'RECENT',
        page: 0,
        size: 12,
      });
      expect(screen.getByText('Cálculo I')).toBeInTheDocument();
      expect(screen.getByText('Maratona de Programação')).toBeInTheDocument();
      expect(screen.getByText('Banco de Dados')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /participar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /solicitar entrada/i })).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });

  it('searches communities using its own search input and submit button', async () => {
    renderExplorePage();

    await waitFor(() => {
      expect(screen.getByText('Cálculo I')).toBeInTheDocument();
    });

    const input = screen.getByLabelText(/buscar comunidades/i);
    fireEvent.change(input, { target: { value: 'Cálculo' } });
    fireEvent.click(screen.getByRole('button', { name: /^buscar$/i }));

    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Cálculo',
          page: 0,
        })
      );
    });
  });

  it('applies visibility, membership, rankingType, sort filters and clears them', async () => {
    renderExplorePage();

    await waitFor(() => {
      expect(screen.getByText('Cálculo I')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/visibilidade/i), { target: { value: 'PRIVATE' } });
    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: 'PRIVATE', page: 0 })
      );
    });

    fireEvent.change(screen.getByLabelText(/participação/i), { target: { value: 'NOT_JOINED' } });
    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: 'PRIVATE', membership: 'NOT_JOINED', page: 0 })
      );
    });

    fireEvent.change(screen.getByLabelText(/ranking/i), { target: { value: 'MONTHLY' } });
    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({
          visibility: 'PRIVATE',
          membership: 'NOT_JOINED',
          rankingType: 'MONTHLY',
          page: 0,
        })
      );
    });

    fireEvent.change(screen.getByLabelText(/ordenação/i), { target: { value: 'MOST_MEMBERS' } });
    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({
          visibility: 'PRIVATE',
          membership: 'NOT_JOINED',
          rankingType: 'MONTHLY',
          sort: 'MOST_MEMBERS',
          page: 0,
        })
      );
    });

    const clearBtn = screen.getByRole('button', { name: /limpar filtros/i });
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith({
        search: undefined,
        visibility: 'ALL',
        membership: 'ALL',
        rankingType: 'ALL',
        sort: 'RECENT',
        page: 0,
        size: 12,
      });
    });
  });

  it('joins a public community when clicking Participar', async () => {
    vi.mocked(communityService.joinCommunity).mockResolvedValue({
      communityId: 'comm-pub',
      userId: 'user-b',
      username: 'student_b',
      name: 'Student B',
      role: 'MEMBER',
      status: 'ACTIVE',
      joinedAt: '2026-10-30T12:00:00Z',
    });

    renderExplorePage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /participar/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /participar/i }));

    await waitFor(() => {
      expect(communityService.joinCommunity).toHaveBeenCalledWith('comm-pub');
    });
  });

  it('requests join on a private community and shows Solicitação enviada', async () => {
    vi.mocked(communityService.requestJoin).mockResolvedValue({
      id: 'req-1',
      communityId: 'comm-priv',
      userId: 'user-b',
      status: 'PENDING',
      createdAt: '2026-10-30T12:00:00Z',
    });

    renderExplorePage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /solicitar entrada/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /solicitar entrada/i }));

    await waitFor(() => {
      expect(communityService.requestJoin).toHaveBeenCalledWith('comm-priv');
      expect(screen.getByText(/solicitação enviada/i)).toBeInTheDocument();
    });
  });

  it('handles pagination when totalPages > 1', async () => {
    vi.mocked(communityService.listCommunities).mockResolvedValue({
      content: mockCommunities,
      page: 0,
      size: 12,
      totalElements: 20,
      totalPages: 2,
      hasNext: true,
    });

    renderExplorePage();

    await waitFor(() => {
      expect(screen.getByText(/página 1 de 2/i)).toBeInTheDocument();
    });

    const nextBtn = screen.getByRole('button', { name: /próxima/i });
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(communityService.listCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1 })
      );
    });
  });
});

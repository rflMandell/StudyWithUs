import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CommunityDetailPage } from '../pages/CommunityDetailPage';
import { communityService } from '../services/communityService';
import { checkinService } from '../services/checkinService';
import { rankingService } from '../services/rankingService';
import { streakService } from '../services/streakService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { Community, CommunityJoinRequest, CommunityMember } from '../types/community';
import { Checkin } from '../types/checkin';
import { RankingEntry } from '../types/ranking';

vi.mock('../services/communityService', () => ({
  communityService: {
    getCommunityDetails: vi.fn(),
    listMembers: vi.fn(),
    listJoinRequests: vi.fn(),
    approveJoinRequest: vi.fn(),
    rejectJoinRequest: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
    joinCommunity: vi.fn(),
    requestJoin: vi.fn(),
    leaveCommunity: vi.fn(),
    updateCommunity: vi.fn(),
    uploadCommunityPhoto: vi.fn(),
    uploadCommunityBanner: vi.fn(),
  },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    validateImageFile: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

vi.mock('../services/checkinService', () => ({
  checkinService: {
    listCommunityCheckins: vi.fn(),
    createCheckin: vi.fn(),
    deleteCheckin: vi.fn(),
    getCheckinDetails: vi.fn(),
  },
}));

vi.mock('../services/rankingService', () => ({
  rankingService: {
    getCommunityRanking: vi.fn(),
    getMyRankingPosition: vi.fn(),
  },
}));

vi.mock('../services/streakService', () => ({
  streakService: {
    getCommunityStreak: vi.fn(),
  },
}));

const mockUser = {
  id: 'owner-id',
  username: 'owner_user',
  name: 'Owner User',
  email: 'owner@uni.edu',
  status: 'ACTIVE' as const,
  lifetimePoints: 100,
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

const mockCommunity: Community = {
  id: 'comm-10',
  name: 'Comunidade de Redes',
  description: 'Estudos de arquitetura de redes',
  visibility: 'PRIVATE',
  ownerId: 'owner-id',
  rankingType: 'WEEKLY',
  timezone: 'America/Sao_Paulo',
  membersCount: 2,
  currentUserRole: 'OWNER',
  createdAt: '2026-10-31T10:00:00Z',
};

const mockMembers: CommunityMember[] = [
  {
    communityId: 'comm-10',
    userId: 'owner-id',
    username: 'owner_user',
    name: 'Owner User',
    avatarUrl: 'https://example.com/owner-avatar.png',
    role: 'OWNER',
    status: 'ACTIVE',
    joinedAt: '2026-10-31T10:00:00Z',
  },
  {
    communityId: 'comm-10',
    userId: 'member-2',
    username: 'colleague_bob',
    name: 'Bob Colleague',
    role: 'MEMBER',
    status: 'ACTIVE',
    joinedAt: '2026-10-31T11:00:00Z',
  },
];

const mockJoinRequests: CommunityJoinRequest[] = [
  {
    id: 'req-1',
    communityId: 'comm-10',
    userId: 'user-candidate',
    status: 'PENDING',
    createdAt: '2026-10-31T12:00:00Z',
  },
];

const mockCheckins: Checkin[] = [
  {
    id: 'checkin-1',
    userId: 'owner-id',
    communityId: 'comm-10',
    caption: 'Estudo do modelo OSI finalizado',
    mediaKeys: ['osi_layer.png'],
    createdAt: '2026-10-31T13:00:00Z',
    updatedAt: '2026-10-31T13:00:00Z',
  },
];

const mockRankings: RankingEntry[] = [
  {
    rankingPeriodId: 'period-1',
    userId: 'owner-id',
    username: 'owner_user',
    name: 'Owner User',
    points: 20,
    position: 1,
    streakAtUpdate: 2,
    updatedAt: '2026-11-03T10:00:00Z',
  },
  {
    rankingPeriodId: 'period-1',
    userId: 'member-2',
    username: 'colleague_bob',
    name: 'Bob Colleague',
    points: 10,
    position: 2,
    streakAtUpdate: 1,
    updatedAt: '2026-11-03T10:00:00Z',
  },
];

const renderDetail = () => {
  return render(
    <MemoryRouter initialEntries={['/communities/comm-10']}>
      <AuthContext.Provider value={mockAuthContext}>
        <Routes>
          <Route path="/communities/:id" element={<CommunityDetailPage />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('CommunityDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkinService.listCommunityCheckins).mockResolvedValue({
      content: mockCheckins,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(rankingService.getCommunityRanking).mockResolvedValue({
      content: mockRankings,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(rankingService.getMyRankingPosition).mockResolvedValue({
      communityId: 'comm-10',
      rankingPeriodId: 'period-1',
      userId: 'owner-id',
      points: 20,
      position: 1,
      streakAtUpdate: 2,
    });
    vi.mocked(streakService.getCommunityStreak).mockResolvedValue({
      communityId: 'comm-10',
      userId: 'owner-id',
      currentStreak: 5,
      longestStreak: 12,
      lastActivityDate: '2026-11-03',
    });
  });

  it('renders community details, check-in feed, and owner tabs', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue(mockCommunity);
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('Comunidade de Redes')).toBeInTheDocument();
      expect(screen.getByText('Estudos de arquitetura de redes')).toBeInTheDocument();
      expect(screen.getByText('5 dias de sequência')).toBeInTheDocument();
      expect(screen.getByText('Estudo do modelo OSI finalizado')).toBeInTheDocument();
      expect(screen.getByText(/Solicitações Pendentes \(1\)/)).toBeInTheDocument();
      const avatarImg = screen.getByAltText('Owner User') as HTMLImageElement;
      expect(avatarImg).toBeInTheDocument();
      expect(avatarImg.src).toBe('https://example.com/owner-avatar.png');
    });
  });

  it('switches to requests tab and approves pending request', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue(mockCommunity);
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.approveJoinRequest).mockResolvedValue({
      ...mockJoinRequests[0],
      status: 'APPROVED',
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText(/Solicitações Pendentes/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Solicitações Pendentes/));

    await waitFor(() => {
      expect(screen.getByText('Aprovar')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Aprovar'));

    await waitFor(() => {
      expect(communityService.approveJoinRequest).toHaveBeenCalledWith('comm-10', 'req-1');
    });
  });

  it('switches to ranking tab and displays community leaderboard', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue(mockCommunity);
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('Ranking')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Ranking'));

    await waitFor(() => {
      expect(screen.getByText('Sua Colocação Atual')).toBeInTheDocument();
      expect(screen.getByText(/Você está no 1º lugar/)).toBeInTheDocument();
      expect(screen.getByText('Tabela Geral de Classificação')).toBeInTheDocument();
    });
  });

  it('renders community banner and profile photo when bannerUrl and imageUrl are present', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue({
      ...mockCommunity,
      imageUrl: 'https://example.com/community-cover.webp',
      bannerUrl: 'https://example.com/community-banner.webp',
    });
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderDetail();

    await waitFor(() => {
      const bannerImg = screen.getByAltText('Banner da comunidade Comunidade de Redes') as HTMLImageElement;
      expect(bannerImg).toBeInTheDocument();
      expect(bannerImg.src).toBe('https://example.com/community-banner.webp');

      const photoImg = screen.getByAltText('Foto da comunidade Comunidade de Redes') as HTMLImageElement;
      expect(photoImg).toBeInTheDocument();
      expect(photoImg.src).toBe('https://example.com/community-cover.webp');
    });
  });

  it('shows a single Configurações button only for OWNER and no quick photo/banner edit buttons', async () => {
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    // OWNER sees exactly 1 Configurações button (top) and no quick edit buttons
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue({
      ...mockCommunity,
      currentUserRole: 'OWNER',
    });
    const { unmount } = renderDetail();

    await waitFor(() => {
      const settingsButtons = screen.getAllByRole('button', { name: /Configurações/i });
      expect(settingsButtons).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Alterar foto da comunidade' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Alterar banner' })).not.toBeInTheDocument();
    });
    unmount();

    // ADMIN, MEMBER, and non-member do NOT see Configurações or quick edit buttons
    for (const role of ['ADMIN', 'MEMBER', null] as const) {
      vi.mocked(communityService.getCommunityDetails).mockResolvedValue({
        ...mockCommunity,
        currentUserRole: role,
      });

      const view = renderDetail();

      await waitFor(() => {
        expect(screen.getByText('Comunidade de Redes')).toBeInTheDocument();
      });

      expect(screen.queryByRole('button', { name: /Configurações/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Alterar foto da comunidade' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Alterar banner' })).not.toBeInTheDocument();

      view.unmount();
    }
  });

  it('clicking Configurações opens the settings overlay modal and closes on close button or backdrop', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue(mockCommunity);
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Configurações/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Configurações/i }));

    await waitFor(() => {
      const dialog = screen.getByRole('dialog', { name: 'Configurações da comunidade' });
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(screen.getByText('Configurações da Comunidade')).toBeInTheDocument();
      expect(screen.getByLabelText('Nome *')).toHaveValue('Comunidade de Redes');
      expect(screen.getByRole('button', { name: /Salvar alterações/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Fechar configurações' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Configurações da comunidade' })).not.toBeInTheDocument();
    });
  });

  it('clicking community banner or photo opens ImageLightboxModal and clicking outside closes it', async () => {
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue({
      ...mockCommunity,
      imageUrl: 'https://example.com/community-cover.webp',
      bannerUrl: 'https://example.com/community-banner.webp',
    });
    vi.mocked(communityService.listMembers).mockResolvedValue({
      content: mockMembers,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    vi.mocked(communityService.listJoinRequests).mockResolvedValue({
      content: mockJoinRequests,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Ampliar banner da comunidade' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ampliar foto da comunidade' })).toBeInTheDocument();
    });

    // Open banner lightbox
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar banner da comunidade' }));
    const bannerDialog = screen.getByRole('dialog', { name: 'Banner da comunidade Comunidade de Redes' });
    expect(bannerDialog).toBeInTheDocument();

    // Click outside image closes lightbox
    fireEvent.click(bannerDialog);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open photo lightbox
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto da comunidade' }));
    const photoDialog = screen.getByRole('dialog', { name: 'Foto da comunidade Comunidade de Redes' });
    expect(photoDialog).toBeInTheDocument();

    // Click outside image closes lightbox
    fireEvent.click(photoDialog);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

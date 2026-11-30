import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PostDetailPage } from '../pages/PostDetailPage';
import { checkinService } from '../services/checkinService';
import { communityService } from '../services/communityService';
import { commentService } from '../services/commentService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { Checkin } from '../types/checkin';
import { Comment } from '../types/comment';

vi.mock('../services/checkinService', () => ({
  checkinService: {
    getCheckinDetails: vi.fn(),
    deleteCheckin: vi.fn(),
    toggleLike: vi.fn(),
  },
}));

vi.mock('../services/communityService', () => ({
  communityService: {
    getCommunityDetails: vi.fn(),
  },
}));

vi.mock('../services/commentService', () => ({
  commentService: {
    listComments: vi.fn(),
    createComment: vi.fn(),
    deleteComment: vi.fn(),
    toggleLike: vi.fn(),
  },
}));

const mockUser = {
  id: 'user-1',
  username: 'alice_study',
  name: 'Alice Estudante',
  email: 'alice@uni.edu',
  status: 'ACTIVE' as const,
  lifetimePoints: 250,
  createdAt: '2026-10-01T10:00:00Z',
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

const mockComments: Comment[] = [
  {
    id: 'comment-1',
    checkinId: 'post-1',
    author: {
      id: 'user-2',
      username: 'bruno_dev',
      name: 'Bruno Silva',
      avatarUrl: null,
    },
    content: 'Excelente resumo sobre grafos!',
    likesCount: 2,
    likedByCurrentUser: false,
    createdAt: '2026-11-29T12:00:00Z',
    updatedAt: '2026-11-29T12:00:00Z',
  },
];

const renderPostDetailPage = (postId = 'post-1') => {
  return render(
    <MemoryRouter initialEntries={[`/posts/${postId}`]}>
      <AuthContext.Provider value={mockAuthContext}>
        <Routes>
          <Route path="/posts/:postId" element={<PostDetailPage />} />
          <Route path="/communities/:id" element={<div>Community Page</div>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('PostDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(commentService.listComments).mockResolvedValue({
      content: mockComments,
      page: 0,
      size: 50,
      totalElements: mockComments.length,
      totalPages: 1,
      hasNext: false,
    });
  });

  it('renders a standalone post with author info, caption, likes, expanded comments, and no community mini-profile', async () => {
    const standalonePost: Checkin = {
      id: 'post-1',
      userId: 'user-1',
      communityId: null,
      caption: 'Concluí 3 horas de estudo focado em Algoritmos e Grafos.',
      likesCount: 5,
      likedByCurrentUser: false,
      commentsCount: 1,
      countsAsCheckin: true,
      authorName: 'Alice Estudante',
      authorUsername: 'alice_study',
      authorLevel: 7,
      authorTitle: 'Mestre dos Estudos',
      createdAt: '2026-11-29T10:00:00Z',
      updatedAt: '2026-11-29T10:00:00Z',
    };

    vi.mocked(checkinService.getCheckinDetails).mockResolvedValue(standalonePost);

    renderPostDetailPage('post-1');

    await waitFor(() => {
      expect(checkinService.getCheckinDetails).toHaveBeenCalledWith('post-1');
      expect(screen.getByText('Concluí 3 horas de estudo focado em Algoritmos e Grafos.')).toBeInTheDocument();
    });

    // Author info
    expect(screen.getAllByText('Alice Estudante').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('@alice_study').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Nv. 7')).toBeInTheDocument();
    expect(screen.getByText('Mestre dos Estudos')).toBeInTheDocument();

    // Likes
    expect(screen.getByText('5 curtidas')).toBeInTheDocument();

    // Expanded comments via CommentSection (defaultExpanded={true})
    await waitFor(() => {
      expect(commentService.listComments).toHaveBeenCalledWith('post-1', 0, 50);
      expect(screen.getByText('Excelente resumo sobre grafos!')).toBeInTheDocument();
      expect(screen.getByText('Bruno Silva')).toBeInTheDocument();
    });

    // Must NOT render community mini-profile
    expect(screen.queryByTestId('community-mini-profile')).not.toBeInTheDocument();
  });

  it('renders a community post with CommunityMiniProfile above the post and links to the community', async () => {
    const communityPost: Checkin = {
      id: 'post-2',
      userId: 'user-2',
      communityId: 'comm-42',
      communityName: 'Clube de Cálculo',
      communityDescription: 'Resolução diária de listas e provas antigas.',
      communityVisibility: 'PUBLIC',
      communityMembersCount: 42,
      caption: 'Lista 4 de integrais múltiplas finalizada!',
      likesCount: 1,
      likedByCurrentUser: true,
      commentsCount: 1,
      authorName: 'Bruno Silva',
      authorUsername: 'bruno_dev',
      createdAt: '2026-11-29T14:00:00Z',
      updatedAt: '2026-11-29T14:00:00Z',
    };

    vi.mocked(checkinService.getCheckinDetails).mockResolvedValue(communityPost);

    renderPostDetailPage('post-2');

    await waitFor(() => {
      expect(screen.getByTestId('community-mini-profile')).toBeInTheDocument();
    });

    const miniProfile = screen.getByTestId('community-mini-profile');
    expect(miniProfile).toHaveTextContent('Clube de Cálculo');
    expect(miniProfile).toHaveTextContent('Pública');
    expect(miniProfile).toHaveTextContent('42 membros');
    expect(miniProfile).toHaveTextContent('Resolução diária de listas e provas antigas.');

    // Links pointing to /communities/comm-42
    const communityLink = screen.getByRole('link', { name: /ver comunidade/i });
    expect(communityLink).toHaveAttribute('href', '/communities/comm-42');
    const nameLink = screen.getByRole('link', { name: 'Clube de Cálculo' });
    expect(nameLink).toHaveAttribute('href', '/communities/comm-42');

    // Mini-profile is rendered before (above) the post article in DOM order
    const article = screen.getByRole('article');
    expect(miniProfile.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Lista 4 de integrais múltiplas finalizada!')).toBeInTheDocument();
  });

  it('fetches fallback community details when communityId is present without communityName', async () => {
    const postWithoutEmbeddedCommunity: Checkin = {
      id: 'post-3',
      userId: 'user-2',
      communityId: 'comm-99',
      caption: 'Revisão de sistemas distribuídos.',
      createdAt: '2026-11-29T15:00:00Z',
      updatedAt: '2026-11-29T15:00:00Z',
    };

    vi.mocked(checkinService.getCheckinDetails).mockResolvedValue(postWithoutEmbeddedCommunity);
    vi.mocked(communityService.getCommunityDetails).mockResolvedValue({
      id: 'comm-99',
      name: 'Sistemas Distribuídos',
      description: 'Grupo privado da pós-graduação.',
      visibility: 'PRIVATE',
      ownerId: 'user-2',
      rankingType: 'WEEKLY',
      timezone: 'America/Sao_Paulo',
      membersCount: 15,
      createdAt: '2026-10-01T10:00:00Z',
    });

    renderPostDetailPage('post-3');

    await waitFor(() => {
      expect(communityService.getCommunityDetails).toHaveBeenCalledWith('comm-99');
      expect(screen.getByTestId('community-mini-profile')).toHaveTextContent('Sistemas Distribuídos');
    });

    const miniProfile = screen.getByTestId('community-mini-profile');
    expect(miniProfile).toHaveTextContent('Privada');
    expect(miniProfile).toHaveTextContent('15 membros');
    expect(miniProfile).toHaveTextContent('Grupo privado da pós-graduação.');
  });

  it('displays 404 error message when post is not found', async () => {
    vi.mocked(checkinService.getCheckinDetails).mockRejectedValue({
      response: { status: 404 },
    });

    renderPostDetailPage('missing-post');

    await waitFor(() => {
      expect(
        screen.getByText('Publicação não encontrada. Ela pode ter sido removida.')
      ).toBeInTheDocument();
    });

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByTestId('community-mini-profile')).not.toBeInTheDocument();
  });

  it('displays 403 error message when post belongs to a private community', async () => {
    vi.mocked(checkinService.getCheckinDetails).mockRejectedValue({
      response: { status: 403 },
    });

    renderPostDetailPage('private-post');

    await waitFor(() => {
      expect(
        screen.getByText(
          'Você não tem permissão para visualizar esta publicação. Ela pertence a uma comunidade privada.'
        )
      ).toBeInTheDocument();
    });

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
});

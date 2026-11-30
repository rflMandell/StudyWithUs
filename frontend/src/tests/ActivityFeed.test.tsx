import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ActivityFeed } from '../components/ActivityFeed';
import { feedService } from '../services/feedService';
import { communityService } from '../services/communityService';
import { realtimeService } from '../services/realtimeService';
import { checkinService } from '../services/checkinService';
import { commentService } from '../services/commentService';
import { FeedItem } from '../types/feed';
import { Community } from '../types/community';
import { RealtimeNotification } from '../types/realtime';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../services/commentService', () => ({
  commentService: {
    listComments: vi.fn(),
  },
}));

vi.mock('../services/feedService', () => ({
  feedService: {
    getFeed: vi.fn(),
    getCommunityFeed: vi.fn(),
  },
}));

vi.mock('../services/communityService', () => ({
  communityService: {
    listMyCommunities: vi.fn(),
  },
}));

vi.mock('../services/realtimeService', () => ({
  realtimeService: {
    subscribe: vi.fn(),
  },
}));

vi.mock('../services/checkinService', () => ({
  checkinService: {
    createCheckin: vi.fn(),
    toggleLike: vi.fn(),
  },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    validateImageFile: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', username: 'test_user', name: 'Test User' },
    isAuthenticated: true,
    isLoading: false,
    error: null,
  }),
}));

const mockCommunities: Community[] = [
  {
    id: 'comm-1',
    name: 'Algoritmos USP',
    visibility: 'PUBLIC',
    ownerId: 'user-1',
    rankingType: 'POINTS',
    timezone: 'America/Sao_Paulo',
    membersCount: 15,
    currentUserRole: 'MEMBER',
    createdAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'comm-2',
    name: 'Cálculo I',
    visibility: 'PUBLIC',
    ownerId: 'user-2',
    rankingType: 'POINTS',
    timezone: 'America/Sao_Paulo',
    membersCount: 20,
    currentUserRole: 'MEMBER',
    createdAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'comm-3',
    name: 'Física Quântica',
    visibility: 'PUBLIC',
    ownerId: 'user-3',
    rankingType: 'POINTS',
    timezone: 'America/Sao_Paulo',
    membersCount: 8,
    currentUserRole: 'MEMBER',
    createdAt: '2026-11-01T10:00:00Z',
  },
];

const mockFeedItems: FeedItem[] = [
  {
    id: 'item-1',
    userId: 'user-1',
    authorUsername: 'marcos_dev',
    authorName: 'Marcos Silva',
    authorAvatarUrl: null,
    communityId: 'comm-1',
    communityName: 'Algoritmos USP',
    caption: 'Finalizei 3 problemas de grafos hoje!',
    mediaKeys: ['grafo.png'],
    createdAt: '2026-11-03T14:00:00Z',
  },
];

const renderComponent = (props?: { pollIntervalMs?: number; onPostCreated?: () => void }) => {
  return render(
    <BrowserRouter>
      <ActivityFeed {...props} />
    </BrowserRouter>
  );
};

describe('ActivityFeed', () => {
  let realtimeCallback: ((notification: RealtimeNotification) => void) | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    realtimeCallback = null;
    vi.mocked(communityService.listMyCommunities).mockResolvedValue([]);
    vi.mocked(realtimeService.subscribe).mockImplementation((cb) => {
      realtimeCallback = cb;
      return () => {
        realtimeCallback = null;
      };
    });
  });

  it('renders empty feed state when user has no activities in their communities or followed users', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValue({
      content: [],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Feed de Atividades')).toBeInTheDocument();
      expect(screen.getByText('Nenhuma atividade recente encontrada.')).toBeInTheDocument();
      expect(
        screen.getByText('Participe de comunidades ou siga outros usuários para acompanhar os estudos no seu feed!')
      ).toBeInTheDocument();
      expect(screen.getByText('Explorar Comunidades')).toBeInTheDocument();
    });
  });

  it('renders posts from followed users and communities with community tag only for community posts', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValueOnce({
      content: [
        ...mockFeedItems,
        {
          id: 'item-followed',
          userId: 'user-followed-99',
          authorUsername: 'rafa_studies',
          authorName: 'Rafael Costa',
          authorAvatarUrl: null,
          communityId: null,
          communityName: null,
          caption: 'Resumo de derivadas concluído!',
          mediaKeys: [],
          createdAt: '2026-11-03T15:00:00Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Rafael Costa')).toBeInTheDocument();
      expect(screen.getByText('@rafa_studies')).toBeInTheDocument();
      expect(screen.getByText('Resumo de derivadas concluído!')).toBeInTheDocument();
      expect(screen.getByText('Algoritmos USP')).toBeInTheDocument();
    });

    // Post outside communities should NOT have any tag like "Post pessoal"
    expect(screen.queryByText('Post pessoal')).not.toBeInTheDocument();

    const authorLink = screen.getByRole('link', { name: 'Rafael Costa' });
    expect(authorLink).toHaveAttribute('href', '/profile/user-followed-99');

    const usernameLink = screen.getByRole('link', { name: '@rafa_studies' });
    expect(usernameLink).toHaveAttribute('href', '/profile/user-followed-99');
  });

  it('renders feed items and handles cursor pagination correctly', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValueOnce({
      content: mockFeedItems,
      nextCursor: 'cursor-token-123',
      hasMore: true,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Marcos Silva')).toBeInTheDocument();
      expect(screen.getByText('@marcos_dev')).toBeInTheDocument();
      expect(screen.getByText('Algoritmos USP')).toBeInTheDocument();
      expect(screen.getByText('Finalizei 3 problemas de grafos hoje!')).toBeInTheDocument();
      expect(screen.getByText('1 anexo(s) incluído(s)')).toBeInTheDocument();
      expect(screen.getByText('Carregar mais atividades')).toBeInTheDocument();
    });

    // Mock page 2 response
    vi.mocked(feedService.getFeed).mockResolvedValueOnce({
      content: [
        {
          id: 'item-2',
          userId: 'user-2',
          authorUsername: 'ana_ufmg',
          authorName: 'Ana Souza',
          authorAvatarUrl: null,
          communityId: 'comm-1',
          communityName: 'Algoritmos USP',
          caption: 'Revisão de árvore binária de busca.',
          mediaKeys: [],
          createdAt: '2026-11-03T13:00:00Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    fireEvent.click(screen.getByText('Carregar mais atividades'));

    await waitFor(() => {
      expect(feedService.getFeed).toHaveBeenCalledWith('cursor-token-123', 10);
      expect(screen.getByText('Ana Souza')).toBeInTheDocument();
      expect(screen.getByText('Revisão de árvore binária de busca.')).toBeInTheDocument();
      expect(screen.queryByText('Carregar mais atividades')).not.toBeInTheDocument();
    });
  });

  it('renders standalone posts without Post pessoal tag, with image and CommentSection without broken community link', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValueOnce({
      content: [
        {
          id: 'standalone-post-1',
          userId: 'user-1',
          authorUsername: 'marcos_dev',
          authorName: 'Marcos Silva',
          authorAvatarUrl: null,
          communityId: null,
          communityName: null,
          caption: 'Meu resumo individual de Banco de Dados!',
          mediaKeys: ['uploads/checkin/db.webp'],
          mediaUrls: ['http://localhost:9000/uploads/checkin/db.webp'],
          commentsCount: 2,
          likesCount: 5,
          likedByCurrentUser: false,
          createdAt: '2026-11-04T12:00:00Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Meu resumo individual de Banco de Dados!')).toBeInTheDocument();
    });

    expect(screen.queryByText('Post pessoal')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Comunidade/i })).not.toBeInTheDocument();
    const links = screen.getAllByRole('link');
    links.forEach((link) => {
      expect(link.getAttribute('href')).not.toContain('/communities/null');
    });

    const img = screen.getByAltText('Foto do check-in 1') as HTMLImageElement;
    expect(img).toHaveAttribute('src', 'http://localhost:9000/uploads/checkin/db.webp');

    expect(screen.getByText('5 curtidas')).toBeInTheDocument();
    expect(screen.getByText(/2 comentário/i)).toBeInTheDocument();
  });

  it('does not render +10 pts badge for standalone post with countsAsCheckin: false', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValueOnce({
      content: [
        {
          id: 'standalone-no-pts',
          userId: 'user-1',
          authorUsername: 'marcos_dev',
          authorName: 'Marcos Silva',
          authorAvatarUrl: null,
          communityId: null,
          communityName: null,
          caption: 'Post social sem check-in de estudo.',
          mediaKeys: [],
          countsAsCheckin: false,
          createdAt: '2026-11-04T13:00:00Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Post social sem check-in de estudo.')).toBeInTheDocument();
    });

    expect(screen.queryByText('Post pessoal')).not.toBeInTheDocument();
    expect(screen.queryByText('+10 pts')).not.toBeInTheDocument();
  });

  it('renders subfeed tabs with up to 2 communities and + link to /communities when user has more than 2 communities', async () => {
    vi.mocked(communityService.listMyCommunities).mockResolvedValue(mockCommunities);
    vi.mocked(feedService.getFeed).mockResolvedValue({
      content: mockFeedItems,
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(feedService.getCommunityFeed).mockResolvedValue({
      content: [
        {
          id: 'comm-post-1',
          userId: 'user-2',
          authorUsername: 'ana_ufmg',
          authorName: 'Ana Souza',
          communityId: 'comm-2',
          communityName: 'Cálculo I',
          caption: 'Lista de integrais resolvida!',
          mediaKeys: [],
          createdAt: '2026-11-05T10:00:00Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'For you' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Algoritmos USP' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Cálculo I' })).toBeInTheDocument();
    });

    // 3rd community should not be rendered as tab; instead "+" link to /communities is shown
    expect(screen.queryByRole('tab', { name: 'Física Quântica' })).not.toBeInTheDocument();
    const plusLink = screen.getByRole('link', { name: 'Ver todas as comunidades' });
    expect(plusLink).toHaveAttribute('href', '/communities');

    // Switch to Cálculo I subfeed
    fireEvent.click(screen.getByRole('tab', { name: 'Cálculo I' }));

    await waitFor(() => {
      expect(feedService.getCommunityFeed).toHaveBeenCalledWith('comm-2', null, 10);
      expect(screen.getByText('Lista de integrais resolvida!')).toBeInTheDocument();
    });
  });

  it('does not render + button when user has 2 or fewer communities', async () => {
    vi.mocked(communityService.listMyCommunities).mockResolvedValue(mockCommunities.slice(0, 2));
    vi.mocked(feedService.getFeed).mockResolvedValue({
      content: [],
      nextCursor: null,
      hasMore: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'For you' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Algoritmos USP' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Cálculo I' })).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: 'Ver todas as comunidades' })).not.toBeInTheDocument();
  });

  it('shows sticky new posts banner when realtime NEW_CHECKIN arrives and refreshes feed on click', async () => {
    vi.mocked(feedService.getFeed)
      .mockResolvedValueOnce({
        content: mockFeedItems,
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        content: [
          {
            id: 'item-new',
            userId: 'user-2',
            authorUsername: 'ana_ufmg',
            authorName: 'Ana Souza',
            communityId: null,
            communityName: null,
            caption: 'Acabei de publicar um novo resumo!',
            mediaKeys: [],
            createdAt: '2026-11-05T12:00:00Z',
          },
          ...mockFeedItems,
        ],
        nextCursor: null,
        hasMore: false,
      });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Finalizei 3 problemas de grafos hoje!')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('new-posts-banner')).not.toBeInTheDocument();

    // Simulate realtime event from another user
    act(() => {
      realtimeCallback?.({
        id: 'notif-1',
        type: 'NEW_CHECKIN',
        communityId: 'comm-1',
        title: 'Novo post',
        message: 'Novo post!',
        data: { actorId: 'user-2', checkinId: 'item-new' },
        timestamp: '2026-11-05T12:00:00Z',
      });
    });

    const banner = await screen.findByTestId('new-posts-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveStyle({ position: 'sticky' });
    expect(screen.getByText('Você possui novos posts! Atualizar feed')).toBeInTheDocument();

    // Click to refresh feed
    fireEvent.click(screen.getByRole('button', { name: /Você possui novos posts/i }));

    await waitFor(() => {
      expect(feedService.getFeed).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Acabei de publicar um novo resumo!')).toBeInTheDocument();
      expect(screen.queryByTestId('new-posts-banner')).not.toBeInTheDocument();
    });
  });

  it('shows sticky new posts banner when periodic polling detects a newer post', async () => {
    vi.mocked(feedService.getFeed)
      .mockResolvedValueOnce({
        content: mockFeedItems,
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        content: [
          {
            id: 'item-polled-new',
            userId: 'user-2',
            authorUsername: 'ana_ufmg',
            authorName: 'Ana Souza',
            caption: 'Post detectado por polling!',
            mediaKeys: [],
            createdAt: '2026-11-05T12:05:00Z',
          },
        ],
        nextCursor: null,
        hasMore: false,
      });

    renderComponent({ pollIntervalMs: 50 });

    await waitFor(() => {
      expect(screen.getByText('Finalizei 3 problemas de grafos hoje!')).toBeInTheDocument();
    });

    await waitFor(
      () => {
        expect(screen.getByTestId('new-posts-banner')).toBeInTheDocument();
      },
      { timeout: 1000 }
    );
  });

  it('renders non-sticky inline post composer at the top of the feed and publishes posts', async () => {
    const onPostCreated = vi.fn();
    vi.mocked(communityService.listMyCommunities).mockResolvedValue(mockCommunities.slice(0, 1));
    vi.mocked(feedService.getFeed).mockResolvedValue({
      content: [],
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(feedService.getCommunityFeed).mockResolvedValue({
      content: [],
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(checkinService.createCheckin).mockResolvedValue({
      id: 'created-inline-1',
      userId: 'user-1',
      communityId: 'comm-1',
      caption: 'Estudo direto do composer!',
      mediaKeys: [],
      countsAsCheckin: true,
      createdAt: '2026-11-05T13:00:00Z',
      updatedAt: '2026-11-05T13:00:00Z',
    });

    renderComponent({ onPostCreated });

    const composer = await screen.findByTestId('feed-post-composer');
    expect(composer).toBeInTheDocument();
    expect(composer.style.position).not.toBe('sticky');
    expect(composer.style.position).not.toBe('fixed');

    // Switch to community tab and post from inline composer
    const commTab = await screen.findByRole('tab', { name: 'Algoritmos USP' });
    fireEvent.click(commTab);

    const textarea = screen.getByPlaceholderText('Compartilhe algo em Algoritmos USP...');
    fireEvent.change(textarea, { target: { value: 'Estudo direto do composer!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Postar' }));

    await waitFor(() => {
      expect(checkinService.createCheckin).toHaveBeenCalledWith(
        {
          communityId: 'comm-1',
          caption: 'Estudo direto do composer!',
          mediaKeys: [],
          countsAsCheckin: true,
        },
        expect.any(String)
      );
      expect(onPostCreated).toHaveBeenCalledTimes(1);
    });
  });

  it('navigates to post detail page when clicking the post box, but prioritizes like and comment actions', async () => {
    vi.mocked(feedService.getFeed).mockResolvedValue({
      content: [
        {
          ...mockFeedItems[0],
          likesCount: 3,
          commentsCount: 1,
          likedByCurrentUser: false,
        },
      ],
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(checkinService.toggleLike).mockResolvedValue({
      targetId: 'item-1',
      liked: true,
      likesCount: 4,
    });
    vi.mocked(commentService.listComments).mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });

    renderComponent();

    const postCard = await screen.findByTestId('feed-post-item-1');

    // Clicking like should toggle like and NOT navigate to post detail
    fireEvent.click(screen.getByRole('button', { name: 'Curtir post' }));
    await waitFor(() => {
      expect(checkinService.toggleLike).toHaveBeenCalledWith('item-1');
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    // Clicking comment toggle should open comments and NOT navigate to post detail
    fireEvent.click(screen.getByRole('button', { name: /1 comentário/i }));
    await waitFor(() => {
      expect(commentService.listComments).toHaveBeenCalledWith('item-1', 0, 50);
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    // Clicking the post card / caption should navigate to /posts/item-1
    fireEvent.click(postCard);
    expect(mockNavigate).toHaveBeenCalledWith('/posts/item-1');
  });
});

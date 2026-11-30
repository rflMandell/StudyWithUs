import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationsPage } from '../pages/NotificationsPage';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { InAppNotification, notificationService } from '../services/notificationService';
import { realtimeService } from '../services/realtimeService';

vi.mock('../services/notificationService', () => ({
  notificationService: {
    listNotifications: vi.fn(),
    getUnreadCount: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

const mockUser = {
  id: 'user-1',
  username: 'alice_study',
  name: 'Alice Estudante',
  email: 'alice@uni.edu',
  status: 'ACTIVE' as const,
  lifetimePoints: 300,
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

const PostRouteDestination = () => {
  const { postId } = useParams<{ postId: string }>();
  return <div data-testid="post-destination">Post destino: {postId}</div>;
};

const renderNotificationsPage = () => {
  return render(
    <MemoryRouter initialEntries={['/notifications']}>
      <AuthContext.Provider value={mockAuthContext}>
        <NotificationProvider>
          <Routes>
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/posts/:postId" element={<PostRouteDestination />} />
          </Routes>
        </NotificationProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

const sampleNotifications: InAppNotification[] = [
  {
    id: 'notif-1',
    type: 'NEW_COMMENT',
    title: 'Novo comentário',
    body: 'Bruno comentou no seu check-in.',
    referenceType: 'COMMENT',
    referenceId: 'comment-10',
    checkinId: 'post-101',
    readAt: null,
    createdAt: '2026-11-30T10:00:00Z',
  },
  {
    id: 'notif-2',
    type: 'COMMENT_REPLY',
    title: 'Nova resposta ao comentário',
    body: 'Carla respondeu ao seu comentário.',
    referenceType: 'COMMENT',
    referenceId: 'comment-11',
    checkinId: 'post-102',
    readAt: '2026-11-30T09:30:00Z',
    createdAt: '2026-11-30T09:00:00Z',
  },
  {
    id: 'notif-3',
    type: 'CHECKIN_LIKED',
    title: 'Curtida na publicação',
    body: 'Diego curtiu sua publicação.',
    referenceType: 'CHECKIN',
    referenceId: 'post-103',
    checkinId: 'post-103',
    readAt: '2026-11-30T08:30:00Z',
    createdAt: '2026-11-30T08:00:00Z',
  },
  {
    id: 'notif-4',
    type: 'COMMENT_LIKED',
    title: 'Curtida no comentário',
    body: 'Elena curtiu seu comentário.',
    referenceType: 'COMMENT',
    referenceId: 'comment-12',
    checkinId: 'post-104',
    readAt: '2026-11-30T07:30:00Z',
    createdAt: '2026-11-30T07:00:00Z',
  },
  {
    id: 'notif-5',
    type: 'RANKING_UPDATED',
    title: 'Ranking atualizado',
    body: 'Você subiu para o 2º lugar no ranking semanal.',
    referenceType: 'COMMUNITY',
    referenceId: 'comm-1',
    checkinId: null,
    readAt: '2026-11-30T06:30:00Z',
    createdAt: '2026-11-30T06:00:00Z',
  },
  {
    id: 'notif-6',
    type: 'BADGE_GRANTED',
    title: 'Nova conquista desbloqueada',
    body: 'Você ganhou a insígnia Maratonista!',
    referenceType: null,
    referenceId: null,
    checkinId: null,
    readAt: '2026-11-30T05:30:00Z',
    createdAt: '2026-11-30T05:00:00Z',
  },
];

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(realtimeService, 'subscribe').mockImplementation(() => () => {});
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue({ unreadCount: 0 });
    vi.mocked(notificationService.markAllAsRead).mockResolvedValue(undefined);
  });

  it('renders all notification types and automatically marks unread notifications as read while clearing the badge', async () => {
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue({ unreadCount: 1 });
    vi.mocked(notificationService.listNotifications).mockResolvedValue({
      content: sampleNotifications,
      page: 0,
      size: 20,
      totalElements: sampleNotifications.length,
      totalPages: 1,
      hasNext: false,
    });

    renderNotificationsPage();

    await waitFor(() => {
      expect(notificationService.listNotifications).toHaveBeenCalledWith(0, 20, false);
      expect(screen.getByText('Novo comentário')).toBeInTheDocument();
      expect(screen.getByText('Nova resposta ao comentário')).toBeInTheDocument();
      expect(screen.getByText('Curtida na publicação')).toBeInTheDocument();
      expect(screen.getByText('Curtida no comentário')).toBeInTheDocument();
      expect(screen.getByText('Ranking atualizado')).toBeInTheDocument();
      expect(screen.getByText('Nova conquista desbloqueada')).toBeInTheDocument();
    });

    // Automatically marks unread notifications as read and clears navbar badge
    await waitFor(() => {
      expect(notificationService.markAllAsRead).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('unread-notifications-badge')).not.toBeInTheDocument();
    });
  });

  it.each([
    { type: 'NEW_COMMENT', title: 'Novo comentário', checkinId: 'post-101' },
    { type: 'COMMENT_REPLY', title: 'Nova resposta ao comentário', checkinId: 'post-102' },
    { type: 'CHECKIN_LIKED', title: 'Curtida na publicação', checkinId: 'post-103' },
    { type: 'COMMENT_LIKED', title: 'Curtida no comentário', checkinId: 'post-104' },
  ])(
    'navigates to /posts/$checkinId when clicking a $type notification',
    async ({ title, checkinId }) => {
      const readNotifications = sampleNotifications.map((item) => ({
        ...item,
        readAt: item.readAt ?? '2026-11-30T10:05:00Z',
      }));

      vi.mocked(notificationService.listNotifications).mockResolvedValue({
        content: readNotifications,
        page: 0,
        size: 20,
        totalElements: readNotifications.length,
        totalPages: 1,
        hasNext: false,
      });

      renderNotificationsPage();

      await waitFor(() => {
        expect(screen.getByText(title)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText(title));

      await waitFor(() => {
        expect(screen.getByTestId('post-destination')).toHaveTextContent(`Post destino: ${checkinId}`);
      });
    }
  );

  it('shows empty state when there are no notifications', async () => {
    vi.mocked(notificationService.listNotifications).mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });

    renderNotificationsPage();

    await waitFor(() => {
      expect(screen.getByText('Você ainda não possui notificações.')).toBeInTheDocument();
    });

    expect(notificationService.markAllAsRead).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /carregar mais/i })).not.toBeInTheDocument();
  });

  it('supports "Carregar mais" pagination when hasNext is true', async () => {
    const firstPageNotification: InAppNotification = {
      id: 'notif-page-1',
      type: 'CHECKIN_LIKED',
      title: 'Curtida página 1',
      body: 'João curtiu seu post.',
      referenceType: 'CHECKIN',
      referenceId: 'post-1',
      checkinId: 'post-1',
      readAt: '2026-11-30T10:00:00Z',
      createdAt: '2026-11-30T09:50:00Z',
    };

    const secondPageNotification: InAppNotification = {
      id: 'notif-page-2',
      type: 'NEW_COMMENT',
      title: 'Comentário página 2',
      body: 'Maria comentou no seu post.',
      referenceType: 'COMMENT',
      referenceId: 'comment-2',
      checkinId: 'post-2',
      readAt: '2026-11-30T08:00:00Z',
      createdAt: '2026-11-30T07:50:00Z',
    };

    vi.mocked(notificationService.listNotifications)
      .mockResolvedValueOnce({
        content: [firstPageNotification],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 2,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        content: [secondPageNotification],
        page: 1,
        size: 20,
        totalElements: 2,
        totalPages: 2,
        hasNext: false,
      });

    renderNotificationsPage();

    await waitFor(() => {
      expect(screen.getByText('Curtida página 1')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /carregar mais/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /carregar mais/i }));

    await waitFor(() => {
      expect(notificationService.listNotifications).toHaveBeenNthCalledWith(2, 1, 20, false);
      expect(screen.getByText('Curtida página 1')).toBeInTheDocument();
      expect(screen.getByText('Comentário página 2')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /carregar mais/i })).not.toBeInTheDocument();
  });
});

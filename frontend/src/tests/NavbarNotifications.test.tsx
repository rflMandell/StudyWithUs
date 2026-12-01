import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Navbar } from '../components/Navbar';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import {
  NotificationContext,
  NotificationContextType,
  NotificationProvider,
  useNotifications,
} from '../context/NotificationContext';
import { notificationService } from '../services/notificationService';
import { realtimeService } from '../services/realtimeService';

vi.mock('../services/notificationService', () => ({
  notificationService: {
    getUnreadCount: vi.fn(),
    listNotifications: vi.fn(),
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
  lifetimePoints: 180,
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

const renderNavbarWithUnreadCount = (unreadCount: number) => {
  const notificationValue: NotificationContextType = {
    unreadCount,
    refreshUnreadCount: vi.fn(),
    decrementUnreadCount: vi.fn(),
    clearUnreadCount: vi.fn(),
  };

  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthContext.Provider value={mockAuthContext}>
        <NotificationContext.Provider value={notificationValue}>
          <Navbar />
        </NotificationContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

const ClearUnreadTrigger: React.FC = () => {
  const { clearUnreadCount } = useNotifications();
  return (
    <button type="button" onClick={clearUnreadCount}>
      Limpar não lidas
    </button>
  );
};

describe('Navbar Notifications Badge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(realtimeService, 'subscribe').mockImplementation(() => () => {});
  });

  it('renders the Notifications link pointing to /notifications', () => {
    renderNavbarWithUnreadCount(0);

    const notificationsLink = screen.getByRole('link', { name: /notificações/i });
    expect(notificationsLink).toBeInTheDocument();
    expect(notificationsLink).toHaveAttribute('href', '/notifications');
  });

  it('renders the Explorar link pointing to /explore', () => {
    renderNavbarWithUnreadCount(0);

    const exploreLink = screen.getByRole('link', { name: /explorar/i });
    expect(exploreLink).toBeInTheDocument();
    expect(exploreLink).toHaveAttribute('href', '/explore');
  });

  it('shows the unseen notifications badge with the exact count when unreadCount > 0', () => {
    renderNavbarWithUnreadCount(7);

    const badge = screen.getByTestId('unread-notifications-badge');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('7');
  });

  it('hides the unseen notifications badge when unreadCount is 0', () => {
    renderNavbarWithUnreadCount(0);

    expect(screen.queryByTestId('unread-notifications-badge')).not.toBeInTheDocument();
  });

  it('hides the unseen notifications badge when clearUnreadCount is triggered', async () => {
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue({ unreadCount: 4 });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthContext.Provider value={mockAuthContext}>
          <NotificationProvider>
            <Navbar />
            <ClearUnreadTrigger />
          </NotificationProvider>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const badge = screen.getByTestId('unread-notifications-badge');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent('4');
    });

    fireEvent.click(screen.getByRole('button', { name: /limpar não lidas/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('unread-notifications-badge')).not.toBeInTheDocument();
    });
  });

  it('caps the badge display at 99+ when unreadCount is greater than 99', () => {
    renderNavbarWithUnreadCount(145);

    const badge = screen.getByTestId('unread-notifications-badge');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('99+');
  });
});

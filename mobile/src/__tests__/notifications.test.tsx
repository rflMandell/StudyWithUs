import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { API_ENDPOINTS } from '@studywithus/shared/api';
import type { InAppNotification } from '@studywithus/shared/types';

import {
  NotificationContext,
  type NotificationContextValue,
} from '@/context/NotificationContext';
import { api } from '@/services/api';
import {
  isNotificationUnread,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  registerDevicePushToken,
  resolveInAppNotificationRoute,
  syncAppBadgeCount,
  unregisterDevicePushToken,
} from '@/services/notificationService';
import { ThemeProvider } from '@/theme';

import NotificationsScreen from '../../app/notifications';

jest.mock('@/services/api', () => {
  const actual = jest.requireActual<typeof import('@/services/api')>('@/services/api');
  return {
    ...actual,
    api: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      patch: jest.fn(),
      delete: jest.fn(),
    },
  };
});

jest.mock('@/services/notificationService', () => {
  const actual = jest.requireActual<typeof import('@/services/notificationService')>(
    '@/services/notificationService',
  );
  return {
    ...actual,
    listNotifications: jest.fn(),
    markNotificationRead: jest.fn(),
    markAllNotificationsRead: jest.fn(),
  };
});

const mockedApi = jest.mocked(api);
const mockedNotifications = jest.mocked(Notifications);
const mockedUseRouter = jest.mocked(useRouter);
const mockedListNotifications = jest.mocked(listNotifications);
const mockedMarkNotificationRead = jest.mocked(markNotificationRead);
const mockedMarkAllNotificationsRead = jest.mocked(markAllNotificationsRead);

const SAMPLE_UNREAD: InAppNotification = {
  id: 'n-1',
  type: 'COMMENT',
  title: 'Novo comentário',
  body: 'Ana comentou no seu check-in.',
  referenceType: 'COMMENT',
  referenceId: 'c-42',
  checkinId: 'post-99',
  read: false,
  readAt: null,
  createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
};

const SAMPLE_READ: InAppNotification = {
  id: 'n-2',
  type: 'BADGE_AWARDED',
  title: 'Novo emblema!',
  body: 'Você desbloqueou Persistente.',
  referenceType: 'BADGE',
  referenceId: 'badge-1',
  checkinId: null,
  read: true,
  readAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
};

function createNotifContext(
  overrides: Partial<NotificationContextValue> = {},
): NotificationContextValue {
  return {
    unreadCount: 2,
    refreshUnreadCount: jest.fn(async () => undefined),
    decrementUnread: jest.fn(),
    clearUnread: jest.fn(),
    registeredPushToken: 'mock-token',
    ...overrides,
  };
}

function renderScreen(contextOverrides: Partial<NotificationContextValue> = {}) {
  const notifContext = createNotifContext(contextOverrides);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <NotificationContext.Provider value={notifContext}>
          <NotificationsScreen />
        </NotificationContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...view, notifContext };
}

describe('notificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('registers and unregisters device push tokens with backend endpoints', async () => {
    mockedApi.post.mockResolvedValueOnce({ data: {} });
    mockedApi.delete.mockResolvedValueOnce({ data: {} });

    await registerDevicePushToken('tok/abc 123', '1.2.3');
    expect(mockedApi.post).toHaveBeenCalledWith(
      API_ENDPOINTS.NOTIFICATIONS.DEVICES,
      expect.objectContaining({
        token: 'tok/abc 123',
        appVersion: '1.2.3',
        platform: expect.stringMatching(/^(IOS|ANDROID)$/),
      }),
    );

    await unregisterDevicePushToken('tok/abc 123');
    expect(mockedApi.delete).toHaveBeenCalledWith(
      API_ENDPOINTS.NOTIFICATIONS.DEVICE_BY_TOKEN('tok/abc 123'),
    );
  });

  it('syncs app badge count safely clamping negative values to 0', async () => {
    await syncAppBadgeCount(5);
    expect(mockedNotifications.setBadgeCountAsync).toHaveBeenCalledWith(5);

    await syncAppBadgeCount(-3);
    expect(mockedNotifications.setBadgeCountAsync).toHaveBeenCalledWith(0);

    mockedNotifications.setBadgeCountAsync.mockRejectedValueOnce(
      new Error('unsupported'),
    );
    await expect(syncAppBadgeCount(2)).resolves.toBeUndefined();
  });

  it('detects unread status and resolves in-app notification routes', () => {
    expect(isNotificationUnread(SAMPLE_UNREAD)).toBe(true);
    expect(isNotificationUnread(SAMPLE_READ)).toBe(false);

    expect(resolveInAppNotificationRoute(SAMPLE_UNREAD)).toBe(
      '/posts/post-99?commentId=c-42',
    );
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: 'CHECKIN',
        referenceId: 'p-1',
        checkinId: null,
      }),
    ).toBe('/posts/p-1');
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: 'COMMUNITY',
        referenceId: 'comm-7',
      }),
    ).toBe('/communities/comm-7');
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: 'USER',
        referenceId: 'u-12',
      }),
    ).toBe('/u/u-12');
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: 'FOLLOW_REQUEST',
        referenceId: 'req-1',
      }),
    ).toBe('/(tabs)/profile');
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: 'BADGE',
      }),
    ).toBe('/(tabs)/gamification');
    expect(
      resolveInAppNotificationRoute({
        ...SAMPLE_READ,
        referenceType: null,
        type: 'STREAK_RISK',
      }),
    ).toBe('/(tabs)/gamification');
  });
});

describe('NotificationsScreen', () => {
  const mockPush = jest.fn();
  const mockBack = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: mockBack,
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  it('filters between all and unread notifications', async () => {
    mockedListNotifications
      .mockResolvedValueOnce({
        content: [SAMPLE_UNREAD, SAMPLE_READ],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 1,
        hasNext: false,
      })
      .mockResolvedValueOnce({
        content: [SAMPLE_UNREAD],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      });

    const { getByTestId, getByText, queryByText } = renderScreen();

    await waitFor(() => {
      expect(getByText('Novo comentário')).toBeTruthy();
      expect(getByText('Novo emblema!')).toBeTruthy();
    });

    fireEvent.press(getByTestId('notifications-filter-unread'));

    await waitFor(() => {
      expect(mockedListNotifications).toHaveBeenLastCalledWith(0, 20, true);
      expect(getByText('Novo comentário')).toBeTruthy();
      expect(queryByText('Novo emblema!')).toBeNull();
    });
  });

  it('marks notification as read, decrements unread count, and navigates', async () => {
    mockedListNotifications.mockResolvedValueOnce({
      content: [SAMPLE_UNREAD],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    mockedMarkNotificationRead.mockResolvedValueOnce({
      ...SAMPLE_UNREAD,
      read: true,
      readAt: new Date().toISOString(),
    });

    const decrementUnread = jest.fn();
    const { getByTestId } = renderScreen({ decrementUnread });

    await waitFor(() => {
      expect(getByTestId('notification-item-n-1')).toBeTruthy();
    });

    fireEvent.press(getByTestId('notification-item-n-1'));

    await waitFor(() => {
      expect(mockedMarkNotificationRead).toHaveBeenCalledWith('n-1');
      expect(decrementUnread).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/posts/post-99?commentId=c-42');
    });
  });

  it('marks all notifications as read and clears badge count', async () => {
    mockedListNotifications.mockResolvedValueOnce({
      content: [SAMPLE_UNREAD],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    mockedMarkAllNotificationsRead.mockResolvedValueOnce(undefined);

    const clearUnread = jest.fn();
    const { getByTestId, queryByTestId } = renderScreen({ clearUnread });

    await waitFor(() => {
      expect(getByTestId('notification-unread-dot-n-1')).toBeTruthy();
    });

    fireEvent.press(getByTestId('mark-all-read-button'));

    await waitFor(() => {
      expect(mockedMarkAllNotificationsRead).toHaveBeenCalledTimes(1);
      expect(clearUnread).toHaveBeenCalledTimes(1);
      expect(queryByTestId('notification-unread-dot-n-1')).toBeNull();
    });
  });

  it('loads more notifications when pagination button is pressed', async () => {
    mockedListNotifications
      .mockResolvedValueOnce({
        content: [SAMPLE_UNREAD],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 2,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        content: [SAMPLE_READ],
        page: 1,
        size: 20,
        totalElements: 2,
        totalPages: 2,
        hasNext: false,
      });

    const { getByTestId, getByText } = renderScreen();

    await waitFor(() => {
      expect(getByTestId('load-more-notifications-button')).toBeTruthy();
    });

    fireEvent.press(getByTestId('load-more-notifications-button'));

    await waitFor(() => {
      expect(mockedListNotifications).toHaveBeenCalledWith(1, 20, false);
      expect(getByText('Novo emblema!')).toBeTruthy();
    });
  });

  it('renders empty state when there are no notifications', async () => {
    mockedListNotifications.mockResolvedValueOnce({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });

    const { getByText } = renderScreen();

    await waitFor(() => {
      expect(getByText('Nenhuma notificação por enquanto')).toBeTruthy();
    });
  });
});

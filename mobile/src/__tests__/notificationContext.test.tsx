import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { RealtimeNotification } from '@studywithus/shared/types';

import { useAuth } from '@/context/AuthContext';
import {
  NotificationProvider,
  useNotifications,
} from '@/context/NotificationContext';
import * as notificationService from '@/services/notificationService';
import { realtimeService } from '@/services/realtimeService';

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('@/services/notificationService', () => ({
  ensureAndroidNotificationChannel: jest.fn(async () => undefined),
  getUnreadCount: jest.fn(async () => ({ unreadCount: 0 })),
  requestAndRegisterPushToken: jest.fn(async () => 'fcm-token-123'),
  syncAppBadgeCount: jest.fn(async () => undefined),
  unregisterDevicePushToken: jest.fn(async () => undefined),
}));

let mockRealtimeListener: ((event: RealtimeNotification) => void) | null = null;
const mockUnsubscribeRealtime = jest.fn();

jest.mock('@/services/realtimeService', () => ({
  realtimeService: {
    subscribe: jest.fn((listener: (event: RealtimeNotification) => void) => {
      mockRealtimeListener = listener;
      return mockUnsubscribeRealtime;
    }),
  },
}));

const mockedUseAuth = jest.mocked(useAuth);
const mockedNotificationService = jest.mocked(notificationService);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <NotificationProvider>{children}</NotificationProvider>
);

describe('NotificationContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRealtimeListener = null;
    mockedUseAuth.mockReturnValue({ isAuthenticated: false } as never);
    mockedNotificationService.getUnreadCount.mockResolvedValue({ unreadCount: 0 });
    mockedNotificationService.requestAndRegisterPushToken.mockResolvedValue('fcm-token-123');
    mockedNotificationService.unregisterDevicePushToken.mockResolvedValue(undefined);
    mockedNotificationService.syncAppBadgeCount.mockResolvedValue(undefined);
    mockedNotificationService.ensureAndroidNotificationChannel.mockResolvedValue(undefined);
  });

  it('does not register push token or fetch unread count while unauthenticated', () => {
    const { result } = renderHook(() => useNotifications(), { wrapper });

    expect(result.current.unreadCount).toBe(0);
    expect(result.current.registeredPushToken).toBeNull();
    expect(mockedNotificationService.getUnreadCount).not.toHaveBeenCalled();
    expect(mockedNotificationService.requestAndRegisterPushToken).not.toHaveBeenCalled();
    expect(realtimeService.subscribe).not.toHaveBeenCalled();
  });

  it('registers device token, syncs unread count/badge, and subscribes to realtime events after auth', async () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true } as never);
    mockedNotificationService.getUnreadCount.mockResolvedValue({ unreadCount: 5 });

    const { result } = renderHook(() => useNotifications(), { wrapper });

    await waitFor(() => {
      expect(result.current.registeredPushToken).toBe('fcm-token-123');
      expect(result.current.unreadCount).toBe(5);
    });

    expect(mockedNotificationService.ensureAndroidNotificationChannel).toHaveBeenCalledTimes(1);
    expect(mockedNotificationService.requestAndRegisterPushToken).toHaveBeenCalledTimes(1);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenCalledWith(5);
    expect(realtimeService.subscribe).toHaveBeenCalledTimes(1);
  });

  it('unregisters push token, resets unread count, and clears badge on logout', async () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true } as never);
    mockedNotificationService.getUnreadCount.mockResolvedValue({ unreadCount: 4 });

    const { result, rerender } = renderHook(() => useNotifications(), { wrapper });

    await waitFor(() => {
      expect(result.current.registeredPushToken).toBe('fcm-token-123');
      expect(result.current.unreadCount).toBe(4);
    });

    jest.clearAllMocks();
    mockedUseAuth.mockReturnValue({ isAuthenticated: false } as never);
    rerender({});

    await waitFor(() => {
      expect(result.current.registeredPushToken).toBeNull();
      expect(result.current.unreadCount).toBe(0);
    });

    expect(mockUnsubscribeRealtime).toHaveBeenCalledTimes(1);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenCalledWith(0);
    expect(mockedNotificationService.unregisterDevicePushToken).toHaveBeenCalledWith(
      'fcm-token-123',
    );
  });

  it('refreshes unread count for non-NEW_CHECKIN realtime events and ignores NEW_CHECKIN', async () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true } as never);
    mockedNotificationService.getUnreadCount
      .mockResolvedValueOnce({ unreadCount: 2 })
      .mockResolvedValueOnce({ unreadCount: 3 });

    const { result } = renderHook(() => useNotifications(), { wrapper });

    await waitFor(() => {
      expect(result.current.unreadCount).toBe(2);
    });

    expect(mockRealtimeListener).not.toBeNull();

    // NEW_CHECKIN should be ignored.
    act(() => {
      mockRealtimeListener?.({
        id: 'evt-1',
        type: 'NEW_CHECKIN',
        title: 'Novo check-in',
        message: 'Alguém postou',
        data: {},
        timestamp: '2026-12-26T12:00:00.000Z',
      });
    });
    expect(mockedNotificationService.getUnreadCount).toHaveBeenCalledTimes(1);

    // Other event types should trigger refresh + badge sync.
    act(() => {
      mockRealtimeListener?.({
        id: 'evt-2',
        type: 'NEW_COMMENT',
        title: 'Comentário',
        message: 'Novo comentário',
        data: {},
        timestamp: '2026-12-26T12:01:00.000Z',
      });
    });

    await waitFor(() => {
      expect(result.current.unreadCount).toBe(3);
    });
    expect(mockedNotificationService.getUnreadCount).toHaveBeenCalledTimes(2);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenCalledWith(3);
  });

  it('supports decrementUnread (clamped at 0) and clearUnread with badge sync', async () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true } as never);
    mockedNotificationService.getUnreadCount.mockResolvedValueOnce({ unreadCount: 2 });

    const { result } = renderHook(() => useNotifications(), { wrapper });

    await waitFor(() => {
      expect(result.current.unreadCount).toBe(2);
    });

    act(() => {
      result.current.decrementUnread();
    });
    expect(result.current.unreadCount).toBe(1);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenCalledWith(1);

    act(() => {
      result.current.decrementUnread(5);
    });
    expect(result.current.unreadCount).toBe(0);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenCalledWith(0);

    act(() => {
      result.current.clearUnread();
    });
    expect(result.current.unreadCount).toBe(0);
    expect(mockedNotificationService.syncAppBadgeCount).toHaveBeenLastCalledWith(0);
  });
});

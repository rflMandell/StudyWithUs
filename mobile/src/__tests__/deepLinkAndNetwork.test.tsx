import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { useDeepLinkHandler } from '@/hooks/useDeepLinkHandler';
import {
  getNetworkStatus,
  setupQueryNetworkManagers,
  subscribeNetworkStatus,
  toNetworkStatus,
} from '@/services/networkService';

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = jest.mocked(useAuth);
const mockedLinking = jest.mocked(Linking);
const mockedNotifications = jest.mocked(Notifications);
const mockedUseRouter = jest.mocked(useRouter);
const mockedNetInfo = NetInfo as unknown as {
  __setMockNetInfoState: (partial: Record<string, unknown>) => void;
};

describe('useDeepLinkHandler', () => {
  const mockPush = jest.fn();
  const mockSetPendingDeepLink = jest.fn();
  let linkingUrlListener: ((event: { url: string }) => void) | null = null;
  let notificationResponseListener:
    | ((response: Notifications.NotificationResponse) => void)
    | null = null;

  beforeEach(() => {
    jest.clearAllMocks();
    linkingUrlListener = null;
    notificationResponseListener = null;

    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as never);

    mockedUseAuth.mockReturnValue({
      status: 'authenticated',
      needsOnboarding: false,
      setPendingDeepLink: mockSetPendingDeepLink,
    } as never);

    mockedLinking.getInitialURL.mockResolvedValue(null);
    mockedLinking.addEventListener.mockImplementation((_type, handler) => {
      linkingUrlListener = handler as (event: { url: string }) => void;
      return { remove: jest.fn() } as never;
    });

    mockedNotifications.getLastNotificationResponseAsync.mockResolvedValue(null);
    mockedNotifications.addNotificationResponseReceivedListener.mockImplementation((handler) => {
      notificationResponseListener = handler;
      return { remove: jest.fn() } as never;
    });
  });

  it('navigates from initial URL and deduplicates repeated Linking events', async () => {
    mockedLinking.getInitialURL.mockResolvedValueOnce('studywithus://posts/abc-123');

    const { unmount } = renderHook(() => useDeepLinkHandler());

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/posts/abc-123');
    });

    // Duplicate initial URL should be ignored.
    act(() => {
      linkingUrlListener?.({ url: 'studywithus://posts/abc-123' });
    });
    expect(mockPush).toHaveBeenCalledTimes(1);

    // Distinct valid URL should route.
    act(() => {
      linkingUrlListener?.({ url: 'https://studywithus.app/communities/math-1?invite=xyz' });
    });
    expect(mockPush).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenLastCalledWith('/communities/math-1?invite=xyz');

    // Unsupported/invalid URL is ignored.
    act(() => {
      linkingUrlListener?.({ url: 'https://evil.example/posts/1' });
    });
    expect(mockPush).toHaveBeenCalledTimes(2);

    unmount();
  });

  it('routes push notification taps and deduplicates by notification identifier', async () => {
    const response = {
      notification: {
        request: {
          identifier: 'notif-1',
          content: {
            data: {
              referenceType: 'COMMENT',
              checkinId: 'post-9',
              referenceId: 'cmt-4',
            },
          },
        },
      },
    } as unknown as Notifications.NotificationResponse;

    mockedNotifications.getLastNotificationResponseAsync.mockResolvedValueOnce(response);

    renderHook(() => useDeepLinkHandler());

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/posts/post-9?commentId=cmt-4');
    });

    // Replaying the same identifier is ignored.
    act(() => {
      notificationResponseListener?.(response);
    });
    expect(mockPush).toHaveBeenCalledTimes(1);

    // New identifier routes normally.
    act(() => {
      notificationResponseListener?.({
        notification: {
          request: {
            identifier: 'notif-2',
            content: {
              data: { type: 'POMODORO_COMPLETE' },
            },
          },
        },
      } as unknown as Notifications.NotificationResponse);
    });
    expect(mockPush).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenLastCalledWith('/pomodoro');
  });

  it('defers navigation via setPendingDeepLink when unauthenticated or needing onboarding', async () => {
    mockedUseAuth.mockReturnValue({
      status: 'unauthenticated',
      needsOnboarding: false,
      setPendingDeepLink: mockSetPendingDeepLink,
    } as never);

    renderHook(() => useDeepLinkHandler());

    act(() => {
      linkingUrlListener?.({ url: 'studywithus://u/ana.silva' });
    });

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockSetPendingDeepLink).toHaveBeenCalledWith('/u/ana.silva');

    mockSetPendingDeepLink.mockClear();
    mockedUseAuth.mockReturnValue({
      status: 'authenticated',
      needsOnboarding: true,
      setPendingDeepLink: mockSetPendingDeepLink,
    } as never);

    renderHook(() => useDeepLinkHandler());

    act(() => {
      linkingUrlListener?.({ url: 'studywithus://paywall?source=settings' });
    });

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockSetPendingDeepLink).toHaveBeenCalledWith('/paywall?source=settings');
  });
});

describe('networkService', () => {
  afterEach(() => {
    mockedNetInfo.__setMockNetInfoState({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
    });
    jest.restoreAllMocks();
  });

  it('converts NetInfoState safely via toNetworkStatus', () => {
    expect(
      toNetworkStatus({ isConnected: true, isInternetReachable: true } as never),
    ).toEqual({ isConnected: true, isInternetReachable: true, isOnline: true });

    expect(
      toNetworkStatus({ isConnected: true, isInternetReachable: null } as never),
    ).toEqual({ isConnected: true, isInternetReachable: null, isOnline: true });

    expect(
      toNetworkStatus({ isConnected: true, isInternetReachable: false } as never),
    ).toEqual({ isConnected: true, isInternetReachable: false, isOnline: false });

    expect(
      toNetworkStatus({ isConnected: false, isInternetReachable: true } as never),
    ).toEqual({ isConnected: false, isInternetReachable: true, isOnline: false });
  });

  it('reads current status with getNetworkStatus and notifies subscribeNetworkStatus listeners', async () => {
    mockedNetInfo.__setMockNetInfoState({
      isConnected: false,
      isInternetReachable: false,
      type: 'none',
    });

    expect(await getNetworkStatus()).toEqual({
      isConnected: false,
      isInternetReachable: false,
      isOnline: false,
    });

    const listener = jest.fn();
    const unsubscribe = subscribeNetworkStatus(listener);

    mockedNetInfo.__setMockNetInfoState({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
    });

    expect(listener).toHaveBeenCalledWith({
      isConnected: true,
      isInternetReachable: true,
      isOnline: true,
    });

    unsubscribe();
    listener.mockClear();

    mockedNetInfo.__setMockNetInfoState({
      isConnected: false,
      isInternetReachable: false,
      type: 'none',
    });
    expect(listener).not.toHaveBeenCalled();
  });

  it('wires React Query onlineManager and focusManager via setupQueryNetworkManagers and cleans up', () => {
    const appStateHandlers: Array<(state: AppStateStatus) => void> = [];
    const removeAppState = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateHandlers.push(listener);
      return { remove: removeAppState } as never;
    });

    const setOnlineSpy = jest.spyOn(onlineManager, 'setOnline');
    const setFocusedSpy = jest.spyOn(focusManager, 'setFocused');

    const cleanup = setupQueryNetworkManagers();

    mockedNetInfo.__setMockNetInfoState({
      isConnected: false,
      isInternetReachable: false,
      type: 'none',
    });
    expect(setOnlineSpy).toHaveBeenCalledWith(false);

    mockedNetInfo.__setMockNetInfoState({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
    });
    expect(setOnlineSpy).toHaveBeenCalledWith(true);

    expect(appStateHandlers).toHaveLength(1);
    appStateHandlers[0]?.('background');
    expect(setFocusedSpy).toHaveBeenCalledWith(false);

    appStateHandlers[0]?.('active');
    expect(setFocusedSpy).toHaveBeenCalledWith(true);

    cleanup();
    expect(removeAppState).toHaveBeenCalledTimes(1);
  });
});

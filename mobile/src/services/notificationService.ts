import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  InAppNotification,
  NotificationPreferences,
  PagedNotificationsResponse,
  UnreadCountResponse,
} from '@studywithus/shared/types';

import { api } from '@/services/api';

export const DEFAULT_ANDROID_CHANNEL_ID = 'studywithus_default';

export async function listNotifications(
  page = 0,
  size = 20,
  unreadOnly = false,
): Promise<PagedNotificationsResponse> {
  const { data } = await api.get<PagedNotificationsResponse>(
    API_ENDPOINTS.NOTIFICATIONS.BASE,
    { params: { page, size, unreadOnly } },
  );
  return data;
}

export async function getUnreadCount(): Promise<UnreadCountResponse> {
  const { data } = await api.get<UnreadCountResponse>(
    API_ENDPOINTS.NOTIFICATIONS.UNREAD_COUNT,
  );
  return data;
}

export async function markNotificationRead(
  notificationId: string,
): Promise<InAppNotification> {
  const { data } = await api.patch<InAppNotification>(
    API_ENDPOINTS.NOTIFICATIONS.MARK_READ(notificationId),
  );
  return data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post(API_ENDPOINTS.NOTIFICATIONS.READ_ALL);
}

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const { data } = await api.get<NotificationPreferences>(
    API_ENDPOINTS.NOTIFICATIONS.PREFERENCES,
  );
  return data;
}

export async function updateNotificationPreferences(
  prefs: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const { data } = await api.put<NotificationPreferences>(
    API_ENDPOINTS.NOTIFICATIONS.PREFERENCES,
    prefs,
  );
  return data;
}

export async function registerDevicePushToken(
  token: string,
  appVersion?: string,
): Promise<void> {
  await api.post(API_ENDPOINTS.NOTIFICATIONS.DEVICES, {
    token,
    platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
    ...(appVersion ? { appVersion } : {}),
  });
}

export async function unregisterDevicePushToken(token: string): Promise<void> {
  await api.delete(API_ENDPOINTS.NOTIFICATIONS.DEVICE_BY_TOKEN(token));
}

export async function syncAppBadgeCount(count: number): Promise<void> {
  try {
    const safeCount = Math.max(0, Math.floor(count));
    await Notifications.setBadgeCountAsync(safeCount);
  } catch {
    // Badge sync is best-effort on unsupported platforms or simulators.
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_ANDROID_CHANNEL_ID, {
      name: 'Notificações StudyWithUs',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
    });
  } catch {
    // Ignore channel setup failures in environments without native support.
  }
}

export async function requestAndRegisterPushToken(
  appVersion?: string,
): Promise<string | null> {
  try {
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted || current.status === 'granted';

    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted || requested.status === 'granted';
    }

    if (!granted) {
      return null;
    }

    const tokenResult = await Notifications.getDevicePushTokenAsync();
    const rawToken =
      typeof tokenResult.data === 'string'
        ? tokenResult.data.trim()
        : String(tokenResult.data ?? '').trim();

    if (!rawToken) {
      return null;
    }

    await registerDevicePushToken(rawToken, appVersion);
    return rawToken;
  } catch {
    return null;
  }
}

export function isNotificationUnread(notification: InAppNotification): boolean {
  if (notification.read === true) {
    return false;
  }
  return notification.read === false || notification.readAt === null;
}

export function resolveInAppNotificationRoute(
  notification: InAppNotification,
): string | null {
  const referenceType = notification.referenceType?.trim().toUpperCase() ?? '';
  const type = notification.type?.trim().toUpperCase() ?? '';
  const referenceId = notification.referenceId?.trim() || null;
  const checkinId = notification.checkinId?.trim() || null;

  if (referenceType === 'CHECKIN') {
    const postId = checkinId || referenceId;
    return postId ? `/posts/${encodeURIComponent(postId)}` : null;
  }

  if (referenceType === 'COMMENT') {
    const postId = checkinId || referenceId;
    if (!postId) {
      return null;
    }
    const base = `/posts/${encodeURIComponent(postId)}`;
    if (checkinId && referenceId) {
      return `${base}?commentId=${encodeURIComponent(referenceId)}`;
    }
    return base;
  }

  if (referenceType === 'COMMUNITY') {
    return referenceId ? `/communities/${encodeURIComponent(referenceId)}` : null;
  }

  if (referenceType === 'USER') {
    return referenceId ? `/u/${encodeURIComponent(referenceId)}` : null;
  }

  if (referenceType === 'FOLLOW_REQUEST') {
    return '/(tabs)/profile';
  }

  if (
    referenceType === 'BADGE' ||
    referenceType === 'CHALLENGE' ||
    referenceType === 'LEAGUE_SEASON' ||
    type === 'STREAK_RISK'
  ) {
    return '/(tabs)/gamification';
  }

  return null;
}

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAuth } from '@/context/AuthContext';
import {
  ensureAndroidNotificationChannel,
  getUnreadCount,
  requestAndRegisterPushToken,
  syncAppBadgeCount,
  unregisterDevicePushToken,
} from '@/services/notificationService';
import { realtimeService } from '@/services/realtimeService';

export interface NotificationContextValue {
  unreadCount: number;
  refreshUnreadCount: () => Promise<void>;
  decrementUnread: (amount?: number) => void;
  clearUnread: () => void;
  registeredPushToken: string | null;
}

const FALLBACK_CONTEXT_VALUE: NotificationContextValue = {
  unreadCount: 0,
  refreshUnreadCount: async () => undefined,
  decrementUnread: () => undefined,
  clearUnread: () => undefined,
  registeredPushToken: null,
};

export const NotificationContext = createContext<NotificationContextValue | null>(
  null,
);

export interface NotificationProviderProps {
  children: React.ReactNode;
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [registeredPushToken, setRegisteredPushToken] = useState<string | null>(null);
  const previousAuthRef = useRef(false);
  const pushTokenRef = useRef<string | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    try {
      const response = await getUnreadCount();
      const nextCount = Math.max(0, response.unreadCount ?? 0);
      setUnreadCount(nextCount);
      await syncAppBadgeCount(nextCount);
    } catch {
      // Keep previous count if the request fails silently.
    }
  }, [isAuthenticated]);

  const decrementUnread = useCallback((amount = 1) => {
    setUnreadCount((prev) => {
      const next = Math.max(0, prev - amount);
      void syncAppBadgeCount(next);
      return next;
    });
  }, []);

  const clearUnread = useCallback(() => {
    setUnreadCount(0);
    void syncAppBadgeCount(0);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const wasAuthenticated = previousAuthRef.current;
    previousAuthRef.current = isAuthenticated;

    if (!isAuthenticated) {
      if (wasAuthenticated) {
        const tokenToRemove = pushTokenRef.current;
        pushTokenRef.current = null;
        setRegisteredPushToken(null);
        setUnreadCount(0);
        void syncAppBadgeCount(0);
        if (tokenToRemove) {
          void unregisterDevicePushToken(tokenToRemove).catch(() => undefined);
        }
      }
      return () => {
        cancelled = true;
      };
    }

    void refreshUnreadCount();

    void (async () => {
      try {
        await ensureAndroidNotificationChannel();
        const token = await requestAndRegisterPushToken();
        if (!cancelled && token) {
          pushTokenRef.current = token;
          setRegisteredPushToken(token);
        }
      } catch {
        // Push registration is best-effort.
      }
    })();

    const unsubscribe = realtimeService.subscribe((event) => {
      if (event.type === 'NEW_CHECKIN') {
        return;
      }
      void refreshUnreadCount();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isAuthenticated, refreshUnreadCount]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      unreadCount,
      refreshUnreadCount,
      decrementUnread,
      clearUnread,
      registeredPushToken,
    }),
    [
      clearUnread,
      decrementUnread,
      refreshUnreadCount,
      registeredPushToken,
      unreadCount,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext) ?? FALLBACK_CONTEXT_VALUE;
}

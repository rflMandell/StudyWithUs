import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import { getFeedPage, type FeedScope } from '@/services/feedService';
import { realtimeService } from '@/services/realtimeService';

export interface UseRealtimeSyncOptions {
  activeScope: FeedScope;
  latestFeedItemId: string | null;
  onNewPostsDetected: () => void;
  onForegroundSync: () => void;
  enabled?: boolean;
  pollIntervalMs?: number;
}

export function useRealtimeSync({
  activeScope,
  latestFeedItemId,
  onNewPostsDetected,
  onForegroundSync,
  enabled = true,
  pollIntervalMs = 30_000,
}: UseRealtimeSyncOptions): void {
  const { isAuthenticated, user, refreshUser } = useAuth();
  const { isOnline } = useOfflineSync();

  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const activeScopeRef = useRef<FeedScope>(activeScope);
  const latestFeedItemIdRef = useRef<string | null>(latestFeedItemId);
  const userIdRef = useRef<string | undefined>(user?.id);
  const onNewPostsDetectedRef = useRef(onNewPostsDetected);
  const onForegroundSyncRef = useRef(onForegroundSync);
  const refreshUserRef = useRef(refreshUser);

  useEffect(() => {
    activeScopeRef.current = activeScope;
  }, [activeScope]);

  useEffect(() => {
    latestFeedItemIdRef.current = latestFeedItemId;
  }, [latestFeedItemId]);

  useEffect(() => {
    userIdRef.current = user?.id;
  }, [user?.id]);

  useEffect(() => {
    onNewPostsDetectedRef.current = onNewPostsDetected;
  }, [onNewPostsDetected]);

  useEffect(() => {
    onForegroundSyncRef.current = onForegroundSync;
  }, [onForegroundSync]);

  useEffect(() => {
    refreshUserRef.current = refreshUser;
  }, [refreshUser]);

  const isActive = enabled && isAuthenticated && isOnline;

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const unsubscribe = realtimeService.subscribe((notification) => {
      if (notification.type === 'NEW_CHECKIN') {
        const actorId =
          notification.data?.authorUserId ||
          notification.data?.actorId ||
          notification.data?.userId;
        if (userIdRef.current && actorId === userIdRef.current) {
          return;
        }

        const currentScope = activeScopeRef.current;
        if (currentScope === 'for-you' || notification.communityId === currentScope) {
          onNewPostsDetectedRef.current();
        }
        return;
      }

      if (
        notification.type === 'POINTS_AWARDED' ||
        notification.type === 'STREAK_UPDATED'
      ) {
        void refreshUserRef.current().catch(() => {});
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isActive]);

  useEffect(() => {
    if (!enabled || !isAuthenticated) {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      const cameToForeground =
        (previousState === 'background' || previousState === 'inactive') &&
        nextState === 'active';

      if (cameToForeground) {
        realtimeService.connect();
        onForegroundSyncRef.current();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [enabled, isAuthenticated]);

  useEffect(() => {
    if (!isActive || pollIntervalMs <= 0) {
      return;
    }

    let cancelled = false;

    const timer = setInterval(() => {
      if (
        cancelled ||
        appStateRef.current !== 'active' ||
        !isOnline ||
        realtimeService.getState() === 'connected'
      ) {
        return;
      }

      void getFeedPage(activeScopeRef.current, null, 1)
        .then((page) => {
          if (cancelled) {
            return;
          }
          const topId = page.content[0]?.id ?? null;
          if (topId && topId !== latestFeedItemIdRef.current) {
            onNewPostsDetectedRef.current();
          }
        })
        .catch(() => {});
    }, pollIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isActive, isOnline, pollIntervalMs]);
}

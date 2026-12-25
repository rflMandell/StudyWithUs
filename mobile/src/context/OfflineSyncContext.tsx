import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryClientContext } from '@tanstack/react-query';

import { AuthContext } from '@/context/AuthContext';
import { getNetworkStatus, subscribeNetworkStatus } from '@/services/networkService';
import {
  offlineQueueManager,
  type ComposerDraft,
  type EnqueueCheckinInput,
  type EnqueueCommentInput,
  type EnqueueCommentLikeInput,
  type EnqueuePostLikeInput,
  type OfflineAction,
  type OfflineCheckinAction,
  type OfflineCommentAction,
  type OfflineCommentLikeAction,
  type OfflinePostLikeAction,
  type OfflineQueueManager,
} from '@/services/offlineQueue';

export interface OfflineSyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  actions: OfflineAction[];
  pendingCount: number;
  failedCount: number;
  publishedCount: number;
  enqueueCheckin: (input: EnqueueCheckinInput) => OfflineCheckinAction | null;
  enqueueComment: (input: EnqueueCommentInput) => OfflineCommentAction | null;
  enqueuePostLike: (input: EnqueuePostLikeInput) => OfflinePostLikeAction | null;
  enqueueCommentLike: (
    input: EnqueueCommentLikeInput
  ) => OfflineCommentLikeAction | null;
  syncNow: (forceDue?: boolean) => Promise<void>;
  retryAction: (id: string) => Promise<void>;
  removeAction: (id: string) => void;
  clearPublished: () => void;
  saveDraft: (
    draft: Omit<ComposerDraft, 'updatedAt'> & { updatedAt?: string }
  ) => ComposerDraft | null;
  loadDraft: () => ComposerDraft | null;
  clearDraft: () => void;
}

const NOOP_FALLBACK: OfflineSyncContextValue = {
  isOnline: true,
  isSyncing: false,
  actions: [],
  pendingCount: 0,
  failedCount: 0,
  publishedCount: 0,
  enqueueCheckin: () => null,
  enqueueComment: () => null,
  enqueuePostLike: () => null,
  enqueueCommentLike: () => null,
  syncNow: async () => undefined,
  retryAction: async () => undefined,
  removeAction: () => undefined,
  clearPublished: () => undefined,
  saveDraft: () => null,
  loadDraft: () => null,
  clearDraft: () => undefined,
};

export const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

export interface OfflineSyncProviderProps {
  children: ReactNode;
  manager?: OfflineQueueManager;
}

export function OfflineSyncProvider({
  children,
  manager = offlineQueueManager,
}: OfflineSyncProviderProps) {
  const queryClient = useContext(QueryClientContext);
  const auth = useContext(AuthContext);

  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actions, setActions] = useState<OfflineAction[]>(() => manager.getActions());

  const isOnlineRef = useRef(isOnline);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    setActions(manager.getActions());
  }, [manager]);

  const syncNow = useCallback(
    async (forceDue = false): Promise<void> => {
      if (!mountedRef.current) {
        return;
      }
      setIsSyncing(true);
      try {
        await manager.processQueue({ forceDue });
      } finally {
        if (mountedRef.current) {
          setIsSyncing(false);
          setActions(manager.getActions());
        }
      }
    },
    [manager]
  );

  // Subscribe to offline queue mutations and handle post-publish cache invalidation.
  useEffect(() => {
    const unsubscribe = manager.subscribe((event) => {
      if (!mountedRef.current) {
        return;
      }
      setActions(manager.getActions());

      if (event.type === 'action_published' && event.action) {
        const published = event.action;

        if (queryClient) {
          void queryClient.invalidateQueries({ queryKey: ['feed'] });

          if (published.type === 'CREATE_CHECKIN') {
            if (published.publishedItem?.id) {
              void queryClient.invalidateQueries({
                queryKey: ['post', published.publishedItem.id],
              });
            }
          } else {
            void queryClient.invalidateQueries({
              queryKey: ['post', published.checkinId],
            });
            void queryClient.invalidateQueries({
              queryKey: ['comments', published.checkinId],
            });
          }
        }

        if (
          published.type === 'CREATE_CHECKIN' &&
          published.payload.countsAsCheckin !== false &&
          typeof auth?.refreshUser === 'function'
        ) {
          void auth.refreshUser().catch(() => undefined);
        }
      }
    });

    return unsubscribe;
  }, [auth, manager, queryClient]);

  // Monitor network connectivity and flush pending actions when coming back online.
  useEffect(() => {
    let active = true;

    void getNetworkStatus()
      .then((status) => {
        if (!active || !mountedRef.current) {
          return;
        }
        const wasOnline = isOnlineRef.current;
        isOnlineRef.current = status.isOnline;
        setIsOnline(status.isOnline);
        if (status.isOnline && (!wasOnline || manager.getActions().some((a) => a.status === 'pending'))) {
          void syncNow();
        }
      })
      .catch(() => undefined);

    const unsubscribeNet = subscribeNetworkStatus((status) => {
      if (!mountedRef.current) {
        return;
      }
      const wasOnline = isOnlineRef.current;
      isOnlineRef.current = status.isOnline;
      setIsOnline(status.isOnline);
      if (status.isOnline && !wasOnline) {
        const hasPending = manager.getActions().some((a) => a.status === 'pending');
        if (hasPending) {
          void syncNow();
        }
      }
    });

    return () => {
      active = false;
      unsubscribeNet();
    };
  }, [manager, syncNow]);

  // Flush pending actions when returning to foreground while online.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      const cameToForeground =
        (prevState === 'background' || prevState === 'inactive') &&
        nextState === 'active';

      if (cameToForeground && isOnlineRef.current) {
        const hasPending = manager.getActions().some((a) => a.status === 'pending');
        if (hasPending) {
          void syncNow();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [manager, syncNow]);

  // Schedule a single timer for the earliest pending exponential backoff retry while online.
  useEffect(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (!isOnline) {
      return;
    }

    const delayMs = manager.getNextRetryDelayMs();
    if (delayMs === null) {
      return;
    }

    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      if (mountedRef.current && isOnlineRef.current) {
        void syncNow();
      }
    }, delayMs);

    return () => {
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [actions, isOnline, manager, syncNow]);

  const enqueueCheckin = useCallback(
    (input: EnqueueCheckinInput) => {
      const created = manager.enqueueCheckin(input);
      setActions(manager.getActions());
      return created;
    },
    [manager]
  );

  const enqueueComment = useCallback(
    (input: EnqueueCommentInput) => {
      const created = manager.enqueueComment(input);
      setActions(manager.getActions());
      return created;
    },
    [manager]
  );

  const enqueuePostLike = useCallback(
    (input: EnqueuePostLikeInput) => {
      const created = manager.enqueuePostLike(input);
      setActions(manager.getActions());
      return created;
    },
    [manager]
  );

  const enqueueCommentLike = useCallback(
    (input: EnqueueCommentLikeInput) => {
      const created = manager.enqueueCommentLike(input);
      setActions(manager.getActions());
      return created;
    },
    [manager]
  );

  const retryAction = useCallback(
    async (id: string) => {
      manager.retryAction(id);
      setActions(manager.getActions());
      if (isOnlineRef.current) {
        await syncNow(true);
      }
    },
    [manager, syncNow]
  );

  const removeAction = useCallback(
    (id: string) => {
      manager.removeAction(id);
      setActions(manager.getActions());
    },
    [manager]
  );

  const clearPublished = useCallback(() => {
    manager.clearPublished();
    setActions(manager.getActions());
  }, [manager]);

  const saveDraft = useCallback(
    (draft: Omit<ComposerDraft, 'updatedAt'> & { updatedAt?: string }) =>
      manager.saveDraft(draft),
    [manager]
  );

  const loadDraft = useCallback(() => manager.loadDraft(), [manager]);

  const clearDraft = useCallback(() => {
    manager.clearDraft();
  }, [manager]);

  const counts = useMemo(() => {
    let pendingCount = 0;
    let failedCount = 0;
    let publishedCount = 0;

    for (const action of actions) {
      if (action.status === 'pending' || action.status === 'syncing') {
        pendingCount += 1;
      } else if (action.status === 'failed') {
        failedCount += 1;
      } else if (action.status === 'published') {
        publishedCount += 1;
      }
    }

    return { pendingCount, failedCount, publishedCount };
  }, [actions]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      isOnline,
      isSyncing,
      actions,
      pendingCount: counts.pendingCount,
      failedCount: counts.failedCount,
      publishedCount: counts.publishedCount,
      enqueueCheckin,
      enqueueComment,
      enqueuePostLike,
      enqueueCommentLike,
      syncNow,
      retryAction,
      removeAction,
      clearPublished,
      saveDraft,
      loadDraft,
      clearDraft,
    }),
    [
      actions,
      clearDraft,
      clearPublished,
      counts.failedCount,
      counts.pendingCount,
      counts.publishedCount,
      enqueueCheckin,
      enqueueComment,
      enqueueCommentLike,
      enqueuePostLike,
      isOnline,
      isSyncing,
      loadDraft,
      removeAction,
      retryAction,
      saveDraft,
      syncNow,
    ]
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);
  return context ?? NOOP_FALLBACK;
}

import * as FileSystem from 'expo-file-system';
import type {
  Checkin,
  Comment,
  CommentAuthor,
  LikeToggleResponse,
  MediaAssetResponse,
} from '@studywithus/shared/types';
import { dehydrate, hydrate } from '@tanstack/react-query';

import {
  appStorage,
  createAppQueryClient,
  createMemoryKeyValueStore,
  queryPersister,
} from '@/storage/localStorage';
import {
  ensureLocalMediaExists,
  OFFLINE_MEDIA_DIR,
  persistLocalMedia,
  removeLocalMedia,
} from '@/services/offlineMediaStore';
import {
  COMPOSER_DRAFT_STORAGE_KEY,
  OFFLINE_QUEUE_STORAGE_KEY,
  OfflineQueueManager,
  type OfflineAction,
  type OfflineCheckinAction,
  type OfflineQueueEvent,
  type OfflineQueueExecutors,
} from '@/services/offlineQueue';

const AUTHOR_INPUT = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  avatarUrl: null,
  level: 5,
  title: 'Focada',
  avatarBorder: 'gold',
};

const COMMENT_AUTHOR: CommentAuthor = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  avatarUrl: null,
};

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'checkin-server-1',
    userId: 'user-1',
    communityId: 'comm-1',
    caption: 'Estudando algoritmos',
    mediaKeys: ['checkins/comm-1/photo.webp'],
    mediaUrls: ['https://cdn.studywithus.app/checkins/comm-1/photo.webp'],
    commentsCount: 0,
    likesCount: 0,
    likedByCurrentUser: false,
    countsAsCheckin: true,
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

function makeComment(overrides: Partial<Comment> = {}): Comment {
  return {
    id: 'comment-server-1',
    checkinId: 'checkin-1',
    parentCommentId: null,
    author: COMMENT_AUTHOR,
    content: 'Ótimo estudo!',
    likesCount: 0,
    likedByCurrentUser: false,
    createdAt: '2026-12-25T10:01:00.000Z',
    updatedAt: '2026-12-25T10:01:00.000Z',
    ...overrides,
  };
}

function makeMediaAsset(overrides: Partial<MediaAssetResponse> = {}): MediaAssetResponse {
  return {
    id: 'media-1',
    ownerId: 'user-1',
    purpose: 'CHECKIN',
    status: 'READY',
    storageKey: 'checkins/comm-1/final-optimized.webp',
    url: 'https://cdn.studywithus.app/checkins/comm-1/final-optimized.webp',
    detectedMimeType: 'image/webp',
    sizeBytes: 204800,
    ...overrides,
  };
}

function makeLikeResponse(targetId: string, liked: boolean): LikeToggleResponse {
  return { targetId, liked, likesCount: liked ? 1 : 0 };
}

function createMockExecutors(
  overrides: Partial<OfflineQueueExecutors> = {},
): jest.Mocked<OfflineQueueExecutors> {
  return {
    uploadCheckinMedia: jest.fn(async () => makeMediaAsset()),
    createCheckin: jest.fn(async () => makeCheckin()),
    createComment: jest.fn(async () => makeComment()),
    togglePostLike: jest.fn(async (id: string) => makeLikeResponse(id, true)),
    toggleCommentLike: jest.fn(async (id: string) => makeLikeResponse(id, true)),
    removeLocalMedia: jest.fn(async () => undefined),
    ...overrides,
  } as jest.Mocked<OfflineQueueExecutors>;
}

const mockFileSystem = FileSystem as typeof FileSystem & {
  __setMockFile: (uri: string, size?: number, isDirectory?: boolean) => void;
};

describe('OfflineQueueManager & offline persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    appStorage.clearAll();
  });

  describe('enqueueing and offlineMediaStore', () => {
    it('persists local photo via offlineMediaStore and enqueues all 4 action types', async () => {
      const sourceUri = 'file:///mock-cache/raw-study-photo.jpg?v=1';
      mockFileSystem.__setMockFile(sourceUri, 250_000);

      const persistedUri = await persistLocalMedia(sourceUri);
      expect(persistedUri.startsWith(OFFLINE_MEDIA_DIR)).toBe(true);
      expect(persistedUri.endsWith('.jpg')).toBe(true);
      expect(await ensureLocalMediaExists(persistedUri)).toBe(true);

      const storage = createMemoryKeyValueStore();
      const manager = new OfflineQueueManager({
        storage,
        executors: createMockExecutors(),
      });

      const checkin = manager.enqueueCheckin({
        payload: { communityId: 'comm-1', caption: 'Foto offline', countsAsCheckin: true },
        localMediaUri: persistedUri,
        author: AUTHOR_INPUT,
        communityName: 'Algoritmos',
      });
      const comment = manager.enqueueComment({
        checkinId: 'checkin-1',
        content: 'Mandou bem!',
        author: COMMENT_AUTHOR,
      });
      const postLike = manager.enqueuePostLike({ checkinId: 'checkin-1', desiredLiked: true });
      const commentLike = manager.enqueueCommentLike({
        checkinId: 'checkin-1',
        commentId: 'comment-1',
        desiredLiked: true,
      });

      const actions = manager.getActions();
      expect(actions).toHaveLength(4);
      expect(actions.map((a) => a.type)).toEqual([
        'CREATE_CHECKIN',
        'CREATE_COMMENT',
        'TOGGLE_POST_LIKE',
        'TOGGLE_COMMENT_LIKE',
      ]);
      expect(checkin.localMediaUri).toBe(persistedUri);
      expect(checkin.optimisticItem.mediaUrls).toEqual([persistedUri]);
      expect(checkin.status).toBe('pending');
      expect(comment.status).toBe('pending');
      expect(postLike.status).toBe('pending');
      expect(commentLike.status).toBe('pending');

      await removeLocalMedia(persistedUri);
      expect(await ensureLocalMediaExists(persistedUri)).toBe(false);
    });
  });

  describe('persistence, rehydration, and crash recovery', () => {
    it('persists actions in KeyValueStore, rehydrates into a fresh instance, and resets stuck syncing actions to pending', () => {
      const storage = createMemoryKeyValueStore();
      let nowMs = 1_700_000_000_000;

      const manager1 = new OfflineQueueManager({
        storage,
        executors: createMockExecutors(),
        now: () => nowMs,
      });

      const checkin = manager1.enqueueCheckin({
        payload: { communityId: 'comm-1', caption: 'Antes do crash' },
        author: AUTHOR_INPUT,
      });
      const comment = manager1.enqueueComment({
        checkinId: 'checkin-1',
        content: 'Comentário pendente',
        author: COMMENT_AUTHOR,
      });

      // Simulate app crash mid-sync: persist the checkin action with status 'syncing'.
      const raw = storage.getString(OFFLINE_QUEUE_STORAGE_KEY);
      expect(raw).not.toBeNull();
      const stored = JSON.parse(raw as string) as OfflineAction[];
      expect(stored).toHaveLength(2);
      const crashed = stored.map((item) =>
        item.id === checkin.id ? { ...item, status: 'syncing' as const } : item,
      );
      storage.set(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(crashed));

      nowMs += 5_000;
      const manager2 = new OfflineQueueManager({
        storage,
        executors: createMockExecutors(),
        now: () => nowMs,
      });

      const rehydrated = manager2.getActions();
      expect(rehydrated).toHaveLength(2);
      expect(rehydrated[0].id).toBe(checkin.id);
      expect(rehydrated[0].status).toBe('pending');
      expect(rehydrated[0].idempotencyKey).toBe(checkin.idempotencyKey);
      expect(rehydrated[0].updatedAt).toBe(new Date(nowMs).toISOString());
      expect(rehydrated[1].id).toBe(comment.id);
      expect(rehydrated[1].status).toBe('pending');

      // Crash recovery should also be persisted back to storage.
      const persistedAfterRecovery = JSON.parse(
        storage.getString(OFFLINE_QUEUE_STORAGE_KEY) as string,
      ) as OfflineAction[];
      expect(persistedAfterRecovery[0].status).toBe('pending');
    });
  });

  describe('draft lifecycle', () => {
    it('supports saveDraft, loadDraft, and clearDraft with persistence', () => {
      const storage = createMemoryKeyValueStore();
      const nowMs = 1_700_000_010_000;
      const manager = new OfflineQueueManager({ storage, now: () => nowMs });

      expect(manager.loadDraft()).toBeNull();

      const saved = manager.saveDraft({
        caption: 'Rascunho de cálculo',
        communityId: 'comm-calc',
        countsAsCheckin: true,
        localMediaUri: 'file:///mock-docs/offline-media/draft.jpg',
      });

      expect(saved.updatedAt).toBe(new Date(nowMs).toISOString());
      expect(manager.loadDraft()).toEqual(saved);

      // Survives a fresh instance reading the same store.
      const reloaded = new OfflineQueueManager({ storage });
      expect(reloaded.loadDraft()).toEqual(saved);

      reloaded.clearDraft();
      expect(reloaded.loadDraft()).toBeNull();
      expect(storage.getString(COMPOSER_DRAFT_STORAGE_KEY)).toBeNull();
    });
  });

  describe('strict FIFO execution order', () => {
    it('executes queued actions sequentially in strict FIFO order on reconnect', async () => {
      const callOrder: string[] = [];
      let releaseFirst!: () => void;
      const firstGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });

      const executors = createMockExecutors({
        createCheckin: jest.fn(async (data) => {
          callOrder.push(`checkin:${data.caption}`);
          await firstGate;
          return makeCheckin({ id: 'checkin-fifo' });
        }),
        createComment: jest.fn(async (_id, data) => {
          callOrder.push(`comment:${data.content}`);
          return makeComment();
        }),
        togglePostLike: jest.fn(async (id) => {
          callOrder.push(`postLike:${id}`);
          return makeLikeResponse(id, true);
        }),
        toggleCommentLike: jest.fn(async (id) => {
          callOrder.push(`commentLike:${id}`);
          return makeLikeResponse(id, true);
        }),
      });

      const manager = new OfflineQueueManager({
        storage: createMemoryKeyValueStore(),
        executors,
      });

      manager.enqueueCheckin({
        payload: { caption: 'primeiro' },
        author: AUTHOR_INPUT,
      });
      manager.enqueueComment({
        checkinId: 'c-1',
        content: 'segundo',
        author: COMMENT_AUTHOR,
      });
      manager.enqueuePostLike({ checkinId: 'c-1', desiredLiked: true });
      manager.enqueueCommentLike({
        checkinId: 'c-1',
        commentId: 'cm-1',
        desiredLiked: true,
      });

      const processing = manager.processQueue();
      // Give the loop a microtask to start the first item.
      await Promise.resolve();
      expect(callOrder).toEqual(['checkin:primeiro']);

      // Concurrent processQueue calls should be ignored while in flight.
      await manager.processQueue();
      expect(callOrder).toEqual(['checkin:primeiro']);

      releaseFirst();
      await processing;

      expect(callOrder).toEqual([
        'checkin:primeiro',
        'comment:segundo',
        'postLike:c-1',
        'commentLike:cm-1',
      ]);
      expect(manager.getActions().every((a) => a.status === 'published')).toBe(true);
    });
  });

  describe('critical idempotency and zero duplicate upload', () => {
    it('reuses Idempotency-Key and persisted uploadedStorageKey without re-uploading after transient 500 error', async () => {
      const storage = createMemoryKeyValueStore();
      let nowMs = 1_700_000_000_000;
      const localUri = `${OFFLINE_MEDIA_DIR}photo-idempotent.jpg`;
      const uploadedKey = 'checkins/comm-1/uploaded-once.webp';
      const seenKeys: string[] = [];
      let createAttempt = 0;

      const executors = createMockExecutors({
        uploadCheckinMedia: jest.fn(async () => makeMediaAsset({ storageKey: uploadedKey })),
        createCheckin: jest.fn(async (data, idempotencyKey) => {
          createAttempt += 1;
          seenKeys.push(idempotencyKey);
          expect(data.mediaKeys).toEqual([uploadedKey]);

          if (createAttempt === 1) {
            const err = Object.assign(new Error('Internal Server Error'), {
              response: { status: 500 },
            });
            throw err;
          }
          return makeCheckin({ id: 'checkin-created-once', mediaKeys: [uploadedKey] });
        }),
      });

      const manager = new OfflineQueueManager({
        storage,
        executors,
        baseRetryDelayMs: 1_000,
        now: () => nowMs,
      });

      const statusHistory: string[] = [];
      manager.subscribe((event: OfflineQueueEvent) => {
        if (event.type === 'action_updated' || event.type === 'action_published') {
          if (event.action) {
            statusHistory.push(event.action.status);
          }
        }
      });

      const enqueued = manager.enqueueCheckin({
        payload: { communityId: 'comm-1', caption: 'Idempotente', countsAsCheckin: true },
        localMediaUri: localUri,
        author: AUTHOR_INPUT,
      });

      // Attempt 1: upload succeeds, createCheckin fails with transient 500.
      await manager.processQueue();

      expect(executors.uploadCheckinMedia).toHaveBeenCalledTimes(1);
      expect(executors.createCheckin).toHaveBeenCalledTimes(1);
      expect(executors.removeLocalMedia).not.toHaveBeenCalled();

      const afterFirstFailure = manager.getActions()[0] as OfflineCheckinAction;
      expect(afterFirstFailure.status).toBe('pending');
      expect(afterFirstFailure.uploadedStorageKey).toBe(uploadedKey);
      expect(afterFirstFailure.attempts).toBe(1);
      expect(afterFirstFailure.nextRetryAt).toBe(nowMs + 1_000);

      // Simulate restart before retry: fresh manager reads persisted uploadedStorageKey & idempotencyKey.
      nowMs += 1_000;
      const restartedManager = new OfflineQueueManager({
        storage,
        executors,
        baseRetryDelayMs: 1_000,
        now: () => nowMs,
      });
      const retryStatuses: string[] = [];
      restartedManager.subscribe((event) => {
        if (
          (event.type === 'action_updated' || event.type === 'action_published') &&
          event.action
        ) {
          retryStatuses.push(event.action.status);
        }
      });

      await restartedManager.processQueue();

      // (a) Exact same Idempotency-Key reused.
      expect(seenKeys).toHaveLength(2);
      expect(seenKeys[0]).toBe(enqueued.idempotencyKey);
      expect(seenKeys[1]).toBe(enqueued.idempotencyKey);

      // (b) uploadCheckinMedia NOT called a second time.
      expect(executors.uploadCheckinMedia).toHaveBeenCalledTimes(1);

      // (c) Only one action exists in the queue (not duplicated).
      const finalActions = restartedManager.getActions();
      expect(finalActions).toHaveLength(1);

      // (d) Status transitioned pending -> syncing -> published and local media removed.
      expect(statusHistory[0]).toBe('pending');
      expect(statusHistory[1]).toBe('syncing');
      expect(retryStatuses).toEqual(['syncing', 'published']);
      expect(finalActions[0].status).toBe('published');
      expect((finalActions[0] as OfflineCheckinAction).publishedItem?.id).toBe(
        'checkin-created-once',
      );
      expect(executors.removeLocalMedia).toHaveBeenCalledTimes(1);
      expect(executors.removeLocalMedia).toHaveBeenCalledWith(localUri);
    });
  });

  describe('backoff vs permanent failure', () => {
    it('applies exponential backoff (1s -> 2s -> 4s) on transient errors', async () => {
      let nowMs = 1_700_000_000_000;
      const executors = createMockExecutors({
        createComment: jest.fn(async () => {
          throw Object.assign(new Error('Network error'), { response: { status: 503 } });
        }),
      });

      const manager = new OfflineQueueManager({
        storage: createMemoryKeyValueStore(),
        executors,
        baseRetryDelayMs: 1_000,
        maxAttempts: 5,
        now: () => nowMs,
      });

      manager.enqueueComment({
        checkinId: 'c-1',
        content: 'Vai falhar temporariamente',
        author: COMMENT_AUTHOR,
      });

      // Attempt 1 -> +1s
      await manager.processQueue();
      let action = manager.getActions()[0];
      expect(action.status).toBe('pending');
      expect(action.attempts).toBe(1);
      expect(action.nextRetryAt).toBe(nowMs + 1_000);

      // Calling before nextRetryAt skips execution.
      nowMs += 500;
      await manager.processQueue();
      expect(executors.createComment).toHaveBeenCalledTimes(1);

      // Attempt 2 -> +2s
      nowMs += 500;
      await manager.processQueue();
      action = manager.getActions()[0];
      expect(action.status).toBe('pending');
      expect(action.attempts).toBe(2);
      expect(action.nextRetryAt).toBe(nowMs + 2_000);

      // Attempt 3 -> +4s
      nowMs += 2_000;
      await manager.processQueue();
      action = manager.getActions()[0];
      expect(action.status).toBe('pending');
      expect(action.attempts).toBe(3);
      expect(action.nextRetryAt).toBe(nowMs + 4_000);
    });

    it.each([422, 403])(
      'immediately marks action as failed on permanent HTTP %i error',
      async (status) => {
        const events: OfflineQueueEvent[] = [];
        const executors = createMockExecutors({
          createCheckin: jest.fn(async () => {
            throw Object.assign(new Error(`HTTP ${status}`), { response: { status } });
          }),
        });

        const manager = new OfflineQueueManager({
          storage: createMemoryKeyValueStore(),
          executors,
        });
        manager.subscribe((e) => events.push(e));

        manager.enqueueCheckin({
          payload: { caption: 'Erro permanente' },
          author: AUTHOR_INPUT,
        });

        await manager.processQueue();

        const action = manager.getActions()[0];
        expect(action.status).toBe('failed');
        expect(action.attempts).toBe(0);
        expect(action.lastError).toBe(`HTTP ${status}`);
        expect(events.some((e) => e.type === 'action_failed')).toBe(true);
      },
    );
  });

  describe('manual queue controls', () => {
    it('supports retryAction, removeAction (cleaning only unreferenced local media), and clearPublished', async () => {
      let shouldFail = true;
      const sharedUri = `${OFFLINE_MEDIA_DIR}shared.jpg`;
      const uniqueUri = `${OFFLINE_MEDIA_DIR}unique.jpg`;

      const executors = createMockExecutors({
        createCheckin: jest.fn(async (data) => {
          if (shouldFail) {
            throw Object.assign(new Error('Forbidden'), { response: { status: 403 } });
          }
          return makeCheckin({ id: `ok-${data.caption}` });
        }),
      });

      const manager = new OfflineQueueManager({
        storage: createMemoryKeyValueStore(),
        executors,
      });

      const shared1 = manager.enqueueCheckin({
        payload: { caption: 'shared1' },
        localMediaUri: sharedUri,
        author: AUTHOR_INPUT,
      });
      const shared2 = manager.enqueueCheckin({
        payload: { caption: 'shared2' },
        localMediaUri: sharedUri,
        author: AUTHOR_INPUT,
      });
      const unique = manager.enqueueCheckin({
        payload: { caption: 'unique' },
        localMediaUri: uniqueUri,
        author: AUTHOR_INPUT,
      });

      await manager.processQueue();
      expect(manager.getActions().every((a) => a.status === 'failed')).toBe(true);

      // Removing shared1 must NOT remove sharedUri because shared2 still references it.
      expect(manager.removeAction(shared1.id)).toBe(true);
      await Promise.resolve();
      expect(executors.removeLocalMedia).not.toHaveBeenCalled();

      // Removing unique MUST remove uniqueUri because nothing else references it.
      expect(manager.removeAction(unique.id)).toBe(true);
      await Promise.resolve();
      expect(executors.removeLocalMedia).toHaveBeenCalledTimes(1);
      expect(executors.removeLocalMedia).toHaveBeenCalledWith(uniqueUri);

      // Retry shared2 manually and clearPublished after it succeeds.
      shouldFail = false;
      const retried = manager.retryAction(shared2.id);
      expect(retried?.status).toBe('pending');
      expect(retried?.attempts).toBe(0);
      expect(retried?.nextRetryAt).toBe(0);
      expect(retried?.lastError).toBeNull();

      await manager.processQueue();
      expect(manager.getActions()[0].status).toBe('published');

      manager.clearPublished();
      expect(manager.getActions()).toHaveLength(0);
    });
  });

  describe('TanStack Query persistence round-trip', () => {
    it('persists and restores dehydrated query cache through queryPersister and appStorage', async () => {
      jest.useFakeTimers();
      try {
        const sourceClient = createAppQueryClient();
        const feedData = [{ id: 'checkin-cached-1', caption: 'Do cache offline' }];
        sourceClient.setQueryData(['feed', 'home'], feedData);

        await queryPersister.persistClient({
          timestamp: Date.now(),
          buster: 'v1',
          clientState: dehydrate(sourceClient),
        });
        // createSyncStoragePersister throttles writes (default 1000ms).
        jest.advanceTimersByTime(1100);

        const restoredPersisted = await queryPersister.restoreClient();
        expect(restoredPersisted).toBeDefined();

        const targetClient = createAppQueryClient();
        hydrate(targetClient, restoredPersisted!.clientState);

        expect(targetClient.getQueryData(['feed', 'home'])).toEqual(feedData);

        await queryPersister.removeClient();
        expect(await queryPersister.restoreClient()).toBeUndefined();
      } finally {
        jest.clearAllTimers();
        jest.useRealTimers();
      }
    });
  });
});

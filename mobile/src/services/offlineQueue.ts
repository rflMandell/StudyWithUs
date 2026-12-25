import type {
  Checkin,
  Comment,
  CommentAuthor,
  CreateCheckinData,
  CreateCommentData,
  FeedItem,
  LikeToggleResponse,
  MediaAssetResponse,
} from '@studywithus/shared/types';
import { generateUUID } from '@studywithus/shared/utils';

import { appStorage, type KeyValueStore } from '@/storage/localStorage';
import { removeLocalMedia as defaultRemoveLocalMedia } from './offlineMediaStore';

export const OFFLINE_QUEUE_STORAGE_KEY = 'swu.offline.queue.v1';
export const COMPOSER_DRAFT_STORAGE_KEY = 'swu.offline.draft.v1';

export type OfflineActionStatus = 'pending' | 'syncing' | 'published' | 'failed';

export const OFFLINE_STATUS_LABELS: Record<OfflineActionStatus, string> = {
  pending: 'Pendente de envio',
  syncing: 'Enviando...',
  published: 'Publicado',
  failed: 'Falha no envio',
};

export interface ComposerDraft {
  caption: string;
  communityId: string | null;
  countsAsCheckin: boolean;
  localMediaUri: string | null;
  updatedAt: string;
}

export interface OfflineActionBase {
  id: string;
  idempotencyKey: string;
  status: OfflineActionStatus;
  attempts: number;
  nextRetryAt: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string | null;
}

export interface OfflineCheckinAction extends OfflineActionBase {
  type: 'CREATE_CHECKIN';
  payload: CreateCheckinData;
  localMediaUri?: string | null;
  uploadedStorageKey?: string | null;
  optimisticItem: FeedItem;
  publishedItem?: Checkin | null;
}

export interface OfflineCommentAction extends OfflineActionBase {
  type: 'CREATE_COMMENT';
  checkinId: string;
  content: string;
  parentCommentId?: string | null;
  optimisticCommentId: string;
  author: CommentAuthor;
  publishedComment?: Comment | null;
}

export interface OfflinePostLikeAction extends OfflineActionBase {
  type: 'TOGGLE_POST_LIKE';
  checkinId: string;
  desiredLiked: boolean;
}

export interface OfflineCommentLikeAction extends OfflineActionBase {
  type: 'TOGGLE_COMMENT_LIKE';
  checkinId: string;
  commentId: string;
  desiredLiked: boolean;
}

export type OfflineAction =
  | OfflineCheckinAction
  | OfflineCommentAction
  | OfflinePostLikeAction
  | OfflineCommentLikeAction;

export interface OfflineQueueEvent {
  type: 'action_updated' | 'action_published' | 'action_failed' | 'queue_changed';
  action?: OfflineAction;
  result?: unknown;
}

export interface OfflineQueueExecutors {
  uploadCheckinMedia: (
    localUri: string,
    communityId?: string | null
  ) => Promise<MediaAssetResponse>;
  createCheckin: (
    data: CreateCheckinData,
    idempotencyKey: string
  ) => Promise<Checkin>;
  createComment: (checkinId: string, data: CreateCommentData) => Promise<Comment>;
  togglePostLike: (checkinId: string) => Promise<LikeToggleResponse>;
  toggleCommentLike: (commentId: string) => Promise<LikeToggleResponse>;
  removeLocalMedia?: (localUri: string) => Promise<void>;
}

export interface OfflineQueueAuthorInput {
  id: string;
  username?: string;
  name?: string;
  avatarUrl?: string | null;
  level?: number;
  title?: string;
  avatarBorder?: string;
}

export interface EnqueueCheckinInput {
  payload: CreateCheckinData;
  localMediaUri?: string | null;
  author: OfflineQueueAuthorInput;
  communityName?: string | null;
  idempotencyKey?: string;
}

export interface EnqueueCommentInput {
  checkinId: string;
  content: string;
  parentCommentId?: string | null;
  author: CommentAuthor;
  idempotencyKey?: string;
}

export interface EnqueuePostLikeInput {
  checkinId: string;
  desiredLiked: boolean;
  idempotencyKey?: string;
}

export interface EnqueueCommentLikeInput {
  checkinId: string;
  commentId: string;
  desiredLiked: boolean;
  idempotencyKey?: string;
}

export interface OfflineQueueManagerOptions {
  storage?: KeyValueStore;
  executors?: Partial<OfflineQueueExecutors>;
  maxAttempts?: number;
  baseRetryDelayMs?: number;
  maxRetryDelayMs?: number;
  now?: () => number;
  autoCleanPublishedMs?: number | null;
}

export interface ProcessQueueOptions {
  forceDue?: boolean;
}

const PERMANENT_HTTP_STATUSES = new Set([400, 403, 404, 422]);
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_RETRY_DELAY_MS = 1000;
const DEFAULT_MAX_RETRY_DELAY_MS = 30_000;

function extractHttpStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) {
    return undefined;
  }
  const candidate = err as { response?: { status?: number }; status?: number };
  if (typeof candidate.response?.status === 'number') {
    return candidate.response.status;
  }
  if (typeof candidate.status === 'number') {
    return candidate.status;
  }
  return undefined;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return err;
  }
  return 'Erro ao sincronizar ação.';
}

export function isPermanentError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  return status !== undefined && PERMANENT_HTTP_STATUSES.has(status);
}

function createDefaultExecutors(): OfflineQueueExecutors {
  return {
    uploadCheckinMedia: async (localUri, communityId) => {
      const { uploadCheckinMedia } = await import('@/services/mediaService');
      return uploadCheckinMedia(localUri, communityId);
    },
    createCheckin: async (data, idempotencyKey) => {
      const { createCheckin } = await import('@/services/checkinService');
      return createCheckin(data, idempotencyKey);
    },
    createComment: async (checkinId, data) => {
      const { createComment } = await import('@/services/commentService');
      return createComment(checkinId, data);
    },
    togglePostLike: async (checkinId) => {
      const { toggleCheckinLike } = await import('@/services/checkinService');
      return toggleCheckinLike(checkinId);
    },
    toggleCommentLike: async (commentId) => {
      const { toggleCommentLike } = await import('@/services/commentService');
      return toggleCommentLike(commentId);
    },
    removeLocalMedia: defaultRemoveLocalMedia,
  };
}

function cloneAction<T extends OfflineAction>(action: T): T {
  return { ...action };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidDraft(value: unknown): value is ComposerDraft {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.caption === 'string' &&
    (value.communityId === null || typeof value.communityId === 'string') &&
    typeof value.countsAsCheckin === 'boolean' &&
    (value.localMediaUri === null || typeof value.localMediaUri === 'string') &&
    typeof value.updatedAt === 'string'
  );
}

export class OfflineQueueManager {
  private readonly storage: KeyValueStore;
  private readonly executors: OfflineQueueExecutors;
  private readonly maxAttempts: number;
  private readonly baseRetryDelayMs: number;
  private readonly maxRetryDelayMs: number;
  private readonly now: () => number;
  private readonly autoCleanPublishedMs: number | null;
  private readonly listeners = new Set<(event: OfflineQueueEvent) => void>();

  private actions: OfflineAction[] = [];
  private isProcessing = false;

  constructor(options: OfflineQueueManagerOptions = {}) {
    this.storage = options.storage ?? appStorage;
    this.executors = {
      ...createDefaultExecutors(),
      ...options.executors,
    };
    this.maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    this.baseRetryDelayMs = options.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
    this.now = options.now ?? (() => Date.now());
    this.autoCleanPublishedMs = options.autoCleanPublishedMs ?? null;

    this.hydrate();
  }

  private hydrate(): void {
    let hydrated: OfflineAction[] = [];
    let needsPersist = false;

    try {
      const raw = this.storage.getString(OFFLINE_QUEUE_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          hydrated = parsed.filter(
            (item): item is OfflineAction =>
              isRecord(item) &&
              typeof item.id === 'string' &&
              typeof item.idempotencyKey === 'string' &&
              typeof item.type === 'string' &&
              typeof item.status === 'string'
          );
        }
      }
    } catch {
      hydrated = [];
    }

    const currentTime = this.now();
    const cleaned: OfflineAction[] = [];

    for (const action of hydrated) {
      if (
        this.autoCleanPublishedMs !== null &&
        action.status === 'published' &&
        currentTime - Date.parse(action.updatedAt) >= this.autoCleanPublishedMs
      ) {
        needsPersist = true;
        continue;
      }
      if (action.status === 'syncing') {
        needsPersist = true;
        cleaned.push({
          ...action,
          status: 'pending',
          updatedAt: new Date(currentTime).toISOString(),
        });
      } else {
        cleaned.push(action);
      }
    }

    this.actions = cleaned;
    if (needsPersist) {
      this.persist();
    }
  }

  private persist(): void {
    try {
      this.storage.set(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(this.actions));
    } catch {
      // Avoid crashing UI on storage write failure.
    }
  }

  private emit(event: OfflineQueueEvent): void {
    this.listeners.forEach((listener) => {
      listener(event);
    });
  }

  private findIndexById(id: string): number {
    return this.actions.findIndex((action) => action.id === id);
  }

  private safeRemoveMedia(localUri: string): Promise<void> {
    if (!this.executors.removeLocalMedia) {
      return Promise.resolve();
    }
    try {
      return Promise.resolve(this.executors.removeLocalMedia(localUri)).catch(
        () => undefined
      );
    } catch {
      return Promise.resolve();
    }
  }

  private cleanExpiredPublished(): void {
    if (this.autoCleanPublishedMs === null) {
      return;
    }
    const currentTime = this.now();
    const next = this.actions.filter((action) => {
      if (action.status !== 'published') {
        return true;
      }
      const updatedMs = Date.parse(action.updatedAt);
      if (Number.isNaN(updatedMs)) {
        return true;
      }
      return currentTime - updatedMs < this.autoCleanPublishedMs!;
    });

    if (next.length !== this.actions.length) {
      this.actions = next;
      this.persist();
      this.emit({ type: 'queue_changed' });
    }
  }

  getActions(): OfflineAction[] {
    return this.actions.map((action) => cloneAction(action));
  }

  subscribe(listener: (event: OfflineQueueEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  enqueueCheckin(input: EnqueueCheckinInput): OfflineCheckinAction {
    const idempotencyKey = input.idempotencyKey ?? generateUUID();
    const nowIso = new Date(this.now()).toISOString();
    const localMediaUri = input.localMediaUri ?? null;

    const optimisticItem: FeedItem = {
      id: `offline-${idempotencyKey}`,
      userId: input.author.id,
      authorUsername: input.author.username,
      authorName: input.author.name,
      authorAvatarUrl: input.author.avatarUrl ?? null,
      authorLevel: input.author.level,
      authorTitle: input.author.title,
      authorAvatarBorder: input.author.avatarBorder,
      communityId: input.payload.communityId ?? null,
      communityName: input.communityName ?? null,
      caption: input.payload.caption ?? '',
      mediaKeys: input.payload.mediaKeys ?? [],
      mediaUrls: localMediaUri ? [localMediaUri] : [],
      commentsCount: 0,
      likesCount: 0,
      likedByCurrentUser: false,
      countsAsCheckin: input.payload.countsAsCheckin ?? true,
      createdAt: nowIso,
    };

    const action: OfflineCheckinAction = {
      id: generateUUID(),
      type: 'CREATE_CHECKIN',
      idempotencyKey,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastError: null,
      payload: { ...input.payload },
      localMediaUri,
      uploadedStorageKey: null,
      optimisticItem,
      publishedItem: null,
    };

    this.actions.push(action);
    this.persist();
    const snapshot = cloneAction(action);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
    return snapshot;
  }

  enqueueComment(input: EnqueueCommentInput): OfflineCommentAction {
    const idempotencyKey = input.idempotencyKey ?? generateUUID();
    const nowIso = new Date(this.now()).toISOString();

    const action: OfflineCommentAction = {
      id: generateUUID(),
      type: 'CREATE_COMMENT',
      idempotencyKey,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastError: null,
      checkinId: input.checkinId,
      content: input.content,
      parentCommentId: input.parentCommentId ?? null,
      optimisticCommentId: `offline-comment-${idempotencyKey}`,
      author: { ...input.author },
      publishedComment: null,
    };

    this.actions.push(action);
    this.persist();
    const snapshot = cloneAction(action);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
    return snapshot;
  }

  enqueuePostLike(input: EnqueuePostLikeInput): OfflinePostLikeAction {
    const idempotencyKey = input.idempotencyKey ?? generateUUID();
    const nowIso = new Date(this.now()).toISOString();

    const action: OfflinePostLikeAction = {
      id: generateUUID(),
      type: 'TOGGLE_POST_LIKE',
      idempotencyKey,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastError: null,
      checkinId: input.checkinId,
      desiredLiked: input.desiredLiked,
    };

    this.actions.push(action);
    this.persist();
    const snapshot = cloneAction(action);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
    return snapshot;
  }

  enqueueCommentLike(input: EnqueueCommentLikeInput): OfflineCommentLikeAction {
    const idempotencyKey = input.idempotencyKey ?? generateUUID();
    const nowIso = new Date(this.now()).toISOString();

    const action: OfflineCommentLikeAction = {
      id: generateUUID(),
      type: 'TOGGLE_COMMENT_LIKE',
      idempotencyKey,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastError: null,
      checkinId: input.checkinId,
      commentId: input.commentId,
      desiredLiked: input.desiredLiked,
    };

    this.actions.push(action);
    this.persist();
    const snapshot = cloneAction(action);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
    return snapshot;
  }

  async processQueue(options: ProcessQueueOptions = {}): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    const { forceDue = false } = options;
    this.isProcessing = true;

    try {
      const snapshotIds = this.actions.map((action) => action.id);

      for (const actionId of snapshotIds) {
        const index = this.findIndexById(actionId);
        if (index === -1) {
          continue;
        }

        const current = this.actions[index];
        if (current.status !== 'pending') {
          continue;
        }

        if (!forceDue && current.nextRetryAt > this.now()) {
          continue;
        }

        await this.executeAction(actionId);
      }

      this.cleanExpiredPublished();
    } finally {
      this.isProcessing = false;
    }
  }

  private async executeAction(actionId: string): Promise<void> {
    const startIndex = this.findIndexById(actionId);
    if (startIndex === -1) {
      return;
    }

    const syncingAction: OfflineAction = {
      ...this.actions[startIndex],
      status: 'syncing',
      updatedAt: new Date(this.now()).toISOString(),
    };
    this.actions[startIndex] = syncingAction;
    this.persist();
    this.emit({ type: 'action_updated', action: cloneAction(syncingAction) });

    try {
      let result: unknown;

      switch (syncingAction.type) {
        case 'CREATE_CHECKIN': {
          let uploadedStorageKey = syncingAction.uploadedStorageKey ?? null;

          if (syncingAction.localMediaUri && !uploadedStorageKey) {
            const asset = await this.executors.uploadCheckinMedia(
              syncingAction.localMediaUri,
              syncingAction.payload.communityId
            );
            uploadedStorageKey = asset.storageKey;

            const afterUploadIndex = this.findIndexById(actionId);
            if (afterUploadIndex === -1) {
              return;
            }
            const afterUpload = this.actions[afterUploadIndex];
            if (afterUpload.type === 'CREATE_CHECKIN') {
              const updatedWithKey: OfflineCheckinAction = {
                ...afterUpload,
                uploadedStorageKey,
                updatedAt: new Date(this.now()).toISOString(),
              };
              this.actions[afterUploadIndex] = updatedWithKey;
              this.persist();
              this.emit({
                type: 'action_updated',
                action: cloneAction(updatedWithKey),
              });
            }
          }

          const checkinPayload: CreateCheckinData = uploadedStorageKey
            ? { ...syncingAction.payload, mediaKeys: [uploadedStorageKey] }
            : { ...syncingAction.payload };

          const publishedCheckin = await this.executors.createCheckin(
            checkinPayload,
            syncingAction.idempotencyKey
          );
          result = publishedCheckin;

          if (syncingAction.localMediaUri) {
            await this.safeRemoveMedia(syncingAction.localMediaUri);
          }

          const doneIndex = this.findIndexById(actionId);
          if (doneIndex === -1) {
            return;
          }
          const doneAction = this.actions[doneIndex];
          if (doneAction.type === 'CREATE_CHECKIN') {
            const publishedAction: OfflineCheckinAction = {
              ...doneAction,
              status: 'published',
              uploadedStorageKey,
              publishedItem: publishedCheckin,
              lastError: null,
              updatedAt: new Date(this.now()).toISOString(),
            };
            this.actions[doneIndex] = publishedAction;
            this.persist();
            const snapshot = cloneAction(publishedAction);
            this.emit({ type: 'action_published', action: snapshot, result });
            this.emit({ type: 'queue_changed', action: snapshot });
          }
          return;
        }

        case 'CREATE_COMMENT': {
          const publishedComment = await this.executors.createComment(
            syncingAction.checkinId,
            {
              content: syncingAction.content,
              parentCommentId: syncingAction.parentCommentId ?? null,
            }
          );
          result = publishedComment;

          const doneIndex = this.findIndexById(actionId);
          if (doneIndex === -1) {
            return;
          }
          const doneAction = this.actions[doneIndex];
          if (doneAction.type === 'CREATE_COMMENT') {
            const publishedAction: OfflineCommentAction = {
              ...doneAction,
              status: 'published',
              publishedComment,
              lastError: null,
              updatedAt: new Date(this.now()).toISOString(),
            };
            this.actions[doneIndex] = publishedAction;
            this.persist();
            const snapshot = cloneAction(publishedAction);
            this.emit({ type: 'action_published', action: snapshot, result });
            this.emit({ type: 'queue_changed', action: snapshot });
          }
          return;
        }

        case 'TOGGLE_POST_LIKE': {
          result = await this.executors.togglePostLike(syncingAction.checkinId);
          break;
        }

        case 'TOGGLE_COMMENT_LIKE': {
          result = await this.executors.toggleCommentLike(syncingAction.commentId);
          break;
        }
      }

      const doneIndex = this.findIndexById(actionId);
      if (doneIndex === -1) {
        return;
      }
      const publishedAction: OfflineAction = {
        ...this.actions[doneIndex],
        status: 'published',
        lastError: null,
        updatedAt: new Date(this.now()).toISOString(),
      };
      this.actions[doneIndex] = publishedAction;
      this.persist();
      const snapshot = cloneAction(publishedAction);
      this.emit({ type: 'action_published', action: snapshot, result });
      this.emit({ type: 'queue_changed', action: snapshot });
    } catch (error) {
      this.handleActionError(actionId, error);
    }
  }

  private handleActionError(actionId: string, error: unknown): void {
    const index = this.findIndexById(actionId);
    if (index === -1) {
      return;
    }

    const current = this.actions[index];
    const message = extractErrorMessage(error);
    const nowMs = this.now();
    const updatedAt = new Date(nowMs).toISOString();

    if (isPermanentError(error)) {
      const failedAction: OfflineAction = {
        ...current,
        status: 'failed',
        lastError: message,
        updatedAt,
      };
      this.actions[index] = failedAction;
      this.persist();
      const snapshot = cloneAction(failedAction);
      this.emit({ type: 'action_failed', action: snapshot });
      this.emit({ type: 'queue_changed', action: snapshot });
      return;
    }

    const attempts = current.attempts + 1;
    if (attempts >= this.maxAttempts) {
      const failedAction: OfflineAction = {
        ...current,
        status: 'failed',
        attempts,
        lastError: message,
        updatedAt,
      };
      this.actions[index] = failedAction;
      this.persist();
      const snapshot = cloneAction(failedAction);
      this.emit({ type: 'action_failed', action: snapshot });
      this.emit({ type: 'queue_changed', action: snapshot });
      return;
    }

    const delay = Math.min(
      this.maxRetryDelayMs,
      this.baseRetryDelayMs * Math.pow(2, attempts - 1)
    );
    const retryAction: OfflineAction = {
      ...current,
      status: 'pending',
      attempts,
      nextRetryAt: nowMs + delay,
      lastError: message,
      updatedAt,
    };
    this.actions[index] = retryAction;
    this.persist();
    const snapshot = cloneAction(retryAction);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
  }

  retryAction(id: string): OfflineAction | null {
    const index = this.findIndexById(id);
    if (index === -1) {
      return null;
    }
    const updated: OfflineAction = {
      ...this.actions[index],
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      lastError: null,
      updatedAt: new Date(this.now()).toISOString(),
    };
    this.actions[index] = updated;
    this.persist();
    const snapshot = cloneAction(updated);
    this.emit({ type: 'action_updated', action: snapshot });
    this.emit({ type: 'queue_changed', action: snapshot });
    return snapshot;
  }

  removeAction(id: string): boolean {
    const index = this.findIndexById(id);
    if (index === -1) {
      return false;
    }
    const [removed] = this.actions.splice(index, 1);
    this.persist();

    if (
      removed &&
      removed.type === 'CREATE_CHECKIN' &&
      removed.localMediaUri &&
      removed.status !== 'published'
    ) {
      const stillReferenced = this.actions.some(
        (action) =>
          action.type === 'CREATE_CHECKIN' &&
          action.localMediaUri === removed.localMediaUri
      );
      if (!stillReferenced) {
        void this.safeRemoveMedia(removed.localMediaUri);
      }
    }

    this.emit({ type: 'queue_changed', action: removed ? cloneAction(removed) : undefined });
    return true;
  }

  clearPublished(): void {
    const next = this.actions.filter((action) => action.status !== 'published');
    if (next.length === this.actions.length) {
      return;
    }
    this.actions = next;
    this.persist();
    this.emit({ type: 'queue_changed' });
  }

  getNextRetryDelayMs(): number | null {
    const currentTime = this.now();
    let earliest: number | null = null;

    for (const action of this.actions) {
      if (action.status !== 'pending' || action.nextRetryAt <= 0) {
        continue;
      }
      if (earliest === null || action.nextRetryAt < earliest) {
        earliest = action.nextRetryAt;
      }
    }

    if (earliest === null) {
      return null;
    }

    return Math.max(0, earliest - currentTime);
  }

  saveDraft(draft: Omit<ComposerDraft, 'updatedAt'> & { updatedAt?: string }): ComposerDraft {
    const normalized: ComposerDraft = {
      caption: draft.caption,
      communityId: draft.communityId,
      countsAsCheckin: draft.countsAsCheckin,
      localMediaUri: draft.localMediaUri,
      updatedAt: draft.updatedAt ?? new Date(this.now()).toISOString(),
    };
    try {
      this.storage.set(COMPOSER_DRAFT_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage write errors for drafts.
    }
    return normalized;
  }

  loadDraft(): ComposerDraft | null {
    try {
      const raw = this.storage.getString(COMPOSER_DRAFT_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      return isValidDraft(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  clearDraft(): void {
    try {
      this.storage.delete(COMPOSER_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage delete errors for drafts.
    }
  }
}

export const offlineQueueManager = new OfflineQueueManager();

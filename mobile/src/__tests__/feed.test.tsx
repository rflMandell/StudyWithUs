import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type {
  Checkin,
  Community,
  FeedItem,
  FeedResponse,
  MediaAssetResponse,
  PagedResponse,
  RealtimeNotification,
  User,
} from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  OfflineSyncContext,
  type OfflineSyncContextValue,
} from '@/context/OfflineSyncContext';
import { createCheckin, toggleCheckinLike } from '@/services/checkinService';
import { getFeedPage, getMyCommunities } from '@/services/feedService';
import { uploadCheckinMedia } from '@/services/mediaService';
import type {
  ComposerDraft,
  EnqueueCheckinInput,
  OfflineAction,
  OfflineCheckinAction,
} from '@/services/offlineQueue';
import { ThemeProvider } from '@/theme';

import HomeScreen from '../../app/(tabs)/index';

const mockRealtimeListeners = new Set<(notification: RealtimeNotification) => void>();

jest.mock('@/services/feedService', () => ({
  getFeedPage: jest.fn(),
  getMyCommunities: jest.fn(),
}));

jest.mock('@/services/checkinService', () => ({
  createCheckin: jest.fn(),
  deleteCheckin: jest.fn(),
  toggleCheckinLike: jest.fn(),
}));

jest.mock('@/services/mediaService', () => ({
  uploadCheckinMedia: jest.fn(),
}));

jest.mock('@/services/offlineMediaStore', () => ({
  persistLocalMedia: jest.fn(async (uri: string) => uri),
  removeLocalMedia: jest.fn(async () => undefined),
}));

jest.mock('@/services/realtimeService', () => ({
  realtimeService: {
    subscribe: jest.fn((listener: (notification: RealtimeNotification) => void) => {
      mockRealtimeListeners.add(listener);
      return () => {
        mockRealtimeListeners.delete(listener);
      };
    }),
    connect: jest.fn(),
    disconnect: jest.fn(),
    getState: jest.fn(() => 'connected'),
  },
}));

const mockedGetFeedPage = jest.mocked(getFeedPage);
const mockedGetMyCommunities = jest.mocked(getMyCommunities);
const mockedCreateCheckin = jest.mocked(createCheckin);
const mockedToggleCheckinLike = jest.mocked(toggleCheckinLike);
const mockedUploadCheckinMedia = jest.mocked(uploadCheckinMedia);
const mockedUseRouter = jest.mocked(useRouter);

const BASE_USER: User = {
  id: 'user-self-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  course: 'Engenharia de Software',
  status: 'ACTIVE',
  lifetimePoints: 1450,
  currentStreak: 12,
  totalXp: 320,
  level: 5,
  createdAt: '2025-01-01T00:00:00.000Z',
};

function makeCommunity(id: string, name: string): Community {
  return {
    id,
    name,
    description: `Comunidade ${name}`,
    visibility: 'PUBLIC',
    ownerId: 'user-owner-1',
    rankingType: 'WEEKLY',
    timezone: 'America/Sao_Paulo',
    membersCount: 15,
    currentUserRole: 'MEMBER',
    createdAt: '2025-01-10T00:00:00.000Z',
  };
}

function makeFeedItem(overrides: Partial<FeedItem> & { id: string; caption: string }): FeedItem {
  return {
    userId: 'user-other-1',
    authorUsername: 'lucas.dev',
    authorName: 'Lucas Dev',
    authorLevel: 4,
    communityId: null,
    communityName: null,
    mediaKeys: [],
    mediaUrls: [],
    commentsCount: 0,
    likesCount: 3,
    likedByCurrentUser: false,
    countsAsCheckin: true,
    createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

function makeCommunitiesPage(communities: Community[]): PagedResponse<Community> {
  return {
    content: communities,
    page: 0,
    size: 50,
    totalElements: communities.length,
    totalPages: 1,
    hasNext: false,
  };
}

function makeFeedResponse(
  content: FeedItem[],
  hasMore = false,
  nextCursor: string | null = null,
): FeedResponse {
  return { content, hasMore, nextCursor };
}

function emitRealtime(notification: RealtimeNotification) {
  act(() => {
    mockRealtimeListeners.forEach((listener) => listener(notification));
  });
}

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: BASE_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(async () => BASE_USER),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

interface RenderHomeOptions {
  isOnline?: boolean;
  authValue?: AuthContextValue;
}

function renderFeedScreen(options: RenderHomeOptions = {}) {
  const { isOnline = true, authValue = createAuthValue() } = options;
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  const enqueueCheckinSpy = jest.fn<
    OfflineCheckinAction | null,
    [EnqueueCheckinInput]
  >();
  const clearDraftSpy = jest.fn();
  const saveDraftSpy = jest.fn<
    ComposerDraft | null,
    [Omit<ComposerDraft, 'updatedAt'> & { updatedAt?: string }]
  >(() => null);

  function OfflineHarness({ children }: { children: React.ReactNode }) {
    const [actions, setActions] = useState<OfflineAction[]>([]);
    const seqRef = useRef(0);

    const enqueueCheckin = useCallback((input: EnqueueCheckinInput) => {
      seqRef.current += 1;
      const nowIso = new Date().toISOString();
      const actionId = `act-${seqRef.current}`;
      const action: OfflineCheckinAction = {
        id: actionId,
        type: 'CREATE_CHECKIN',
        idempotencyKey: input.idempotencyKey ?? `idem-${seqRef.current}`,
        status: 'pending',
        attempts: 0,
        nextRetryAt: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastError: null,
        payload: { ...input.payload },
        localMediaUri: input.localMediaUri ?? null,
        uploadedStorageKey: null,
        optimisticItem: {
          id: `offline-${actionId}`,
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
          mediaKeys: [],
          mediaUrls: input.localMediaUri ? [input.localMediaUri] : [],
          commentsCount: 0,
          likesCount: 0,
          likedByCurrentUser: false,
          countsAsCheckin: input.payload.countsAsCheckin ?? true,
          createdAt: nowIso,
        },
        publishedItem: null,
      };
      enqueueCheckinSpy(input);
      setActions((prev) => [...prev, action]);
      return action;
    }, []);

    const value = useMemo<OfflineSyncContextValue>(
      () => ({
        isOnline,
        isSyncing: false,
        actions,
        pendingCount: actions.filter((a) => a.status === 'pending' || a.status === 'syncing').length,
        failedCount: actions.filter((a) => a.status === 'failed').length,
        publishedCount: actions.filter((a) => a.status === 'published').length,
        enqueueCheckin,
        enqueueComment: jest.fn(() => null),
        enqueuePostLike: jest.fn(() => null),
        enqueueCommentLike: jest.fn(() => null),
        syncNow: jest.fn(async () => undefined),
        retryAction: jest.fn(async () => undefined),
        removeAction: jest.fn(),
        clearPublished: jest.fn(),
        saveDraft: saveDraftSpy,
        loadDraft: () => null,
        clearDraft: clearDraftSpy,
      }),
      [actions, enqueueCheckin],
    );

    return (
      <OfflineSyncContext.Provider value={value}>
        {children}
      </OfflineSyncContext.Provider>
    );
  }

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <AuthContext.Provider value={authValue}>
            <OfflineHarness>
              <HomeScreen />
            </OfflineHarness>
          </AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

  return {
    ...utils,
    queryClient,
    authValue,
    enqueueCheckinSpy,
    clearDraftSpy,
    saveDraftSpy,
  };
}

describe('Unified Feed (HomeScreen)', () => {
  const mockPush = jest.fn();
  let appStateListener: ((state: AppStateStatus) => void) | null = null;
  let appStateSpy: jest.SpyInstance;
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRealtimeListeners.clear();
    appStateListener = null;

    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);

    appStateSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateListener = handler;
        return { remove: jest.fn() };
      });

    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    mockedGetMyCommunities.mockResolvedValue(
      makeCommunitiesPage([
        makeCommunity('comm-1', 'Cálculo I'),
        makeCommunity('comm-2', 'Algoritmos'),
      ]),
    );
    mockedGetFeedPage.mockResolvedValue(
      makeFeedResponse([makeFeedItem({ id: 'post-1', caption: 'Post inicial do feed' })]),
    );
    mockedToggleCheckinLike.mockResolvedValue({
      targetId: 'post-1',
      liked: true,
      likesCount: 4,
    });
  });

  afterEach(() => {
    appStateSpy.mockRestore();
    alertSpy.mockRestore();
  });

  describe('Subfeeds', () => {
    it('renders "For you" and first 2 communities, hiding "+" when <= 2 communities', async () => {
      mockedGetMyCommunities.mockResolvedValue(
        makeCommunitiesPage([
          makeCommunity('comm-1', 'Cálculo I'),
          makeCommunity('comm-2', 'Algoritmos'),
        ]),
      );

      const { getByTestId, getByText, queryByTestId } = renderFeedScreen();

      await waitFor(() => {
        expect(getByTestId('subfeed-tab-comm-1')).toBeTruthy();
      });

      expect(getByTestId('subfeed-tab-for-you')).toBeTruthy();
      expect(getByText('For you')).toBeTruthy();
      expect(getByText('Cálculo I')).toBeTruthy();
      expect(getByTestId('subfeed-tab-comm-2')).toBeTruthy();
      expect(getByText('Algoritmos')).toBeTruthy();
      expect(queryByTestId('subfeed-tab-more')).toBeNull();
    });

    it('shows "+" button when > 2 communities and navigates to /(tabs)/communities', async () => {
      mockedGetMyCommunities.mockResolvedValue(
        makeCommunitiesPage([
          makeCommunity('comm-1', 'Cálculo I'),
          makeCommunity('comm-2', 'Algoritmos'),
          makeCommunity('comm-3', 'Banco de Dados'),
        ]),
      );

      const { getByTestId, queryByTestId } = renderFeedScreen();

      await waitFor(() => {
        expect(getByTestId('subfeed-tab-more')).toBeTruthy();
      });

      expect(getByTestId('subfeed-tab-comm-1')).toBeTruthy();
      expect(getByTestId('subfeed-tab-comm-2')).toBeTruthy();
      expect(queryByTestId('subfeed-tab-comm-3')).toBeNull();

      fireEvent.press(getByTestId('subfeed-tab-more'));
      expect(mockPush).toHaveBeenCalledWith('/(tabs)/communities');
    });
  });

  describe('Cursor pagination', () => {
    it('loads page 1, fetches page 2 on load-more press, and deduplicates overlapping IDs', async () => {
      const item1 = makeFeedItem({ id: 'p-1', caption: 'Primeiro post' });
      const item2 = makeFeedItem({ id: 'p-2', caption: 'Post duplicado entre páginas' });
      const item3 = makeFeedItem({ id: 'p-3', caption: 'Terceiro post' });

      mockedGetFeedPage
        .mockResolvedValueOnce(makeFeedResponse([item1, item2], true, 'cursor-1'))
        .mockResolvedValueOnce(makeFeedResponse([item2, item3], false, null));

      const { getByTestId, getByText, getAllByText, queryByTestId } = renderFeedScreen();

      await waitFor(() => {
        expect(getByText('Primeiro post')).toBeTruthy();
      });
      expect(getByText('Post duplicado entre páginas')).toBeTruthy();
      expect(getByTestId('load-more-feed-button')).toBeTruthy();

      fireEvent.press(getByTestId('load-more-feed-button'));

      await waitFor(() => {
        expect(getByText('Terceiro post')).toBeTruthy();
      });

      expect(mockedGetFeedPage).toHaveBeenNthCalledWith(1, 'for-you', null, 10);
      expect(mockedGetFeedPage).toHaveBeenNthCalledWith(2, 'for-you', 'cursor-1', 10);
      expect(getAllByText('Post duplicado entre páginas')).toHaveLength(1);
      expect(queryByTestId('load-more-feed-button')).toBeNull();
    });
  });

  describe('Pull-to-refresh', () => {
    it('triggers RefreshControl onRefresh and reloads feed', async () => {
      mockedGetFeedPage
        .mockResolvedValueOnce(
          makeFeedResponse([makeFeedItem({ id: 'p-1', caption: 'Post antes do refresh' })]),
        )
        .mockResolvedValueOnce(
          makeFeedResponse([makeFeedItem({ id: 'p-2', caption: 'Post atualizado' })]),
        );

      const { getByTestId, getByText } = renderFeedScreen();

      await waitFor(() => {
        expect(getByText('Post antes do refresh')).toBeTruthy();
      });

      const refreshControl = getByTestId('feed-list').props.refreshControl as {
        props: { onRefresh: () => void };
      };
      await act(async () => {
        refreshControl.props.onRefresh();
      });

      await waitFor(() => {
        expect(getByText('Post atualizado')).toBeTruthy();
      });
      expect(mockedGetFeedPage).toHaveBeenCalledTimes(2);
    });
  });

  describe('Realtime sync', () => {
    it('ignores NEW_CHECKIN from own user and shows banner for another user, refreshing on press', async () => {
      mockedGetFeedPage
        .mockResolvedValueOnce(
          makeFeedResponse([makeFeedItem({ id: 'p-1', caption: 'Feed inicial' })]),
        )
        .mockResolvedValueOnce(
          makeFeedResponse([makeFeedItem({ id: 'p-new', caption: 'Novo post em tempo real' })]),
        );

      const { getByTestId, getByText, queryByTestId } = renderFeedScreen();

      await waitFor(() => {
        expect(getByText('Feed inicial')).toBeTruthy();
      });

      // Own user event -> must NOT show banner
      emitRealtime({
        id: 'notif-own',
        type: 'NEW_CHECKIN',
        title: 'Novo check-in',
        message: 'Seu check-in',
        data: { authorUserId: BASE_USER.id },
        timestamp: new Date().toISOString(),
      });
      expect(queryByTestId('new-posts-banner')).toBeNull();

      // Another user event -> MUST show banner
      emitRealtime({
        id: 'notif-other',
        type: 'NEW_CHECKIN',
        title: 'Novo check-in',
        message: 'Outro estudante publicou',
        data: { authorUserId: 'user-other-99' },
        timestamp: new Date().toISOString(),
      });

      await waitFor(() => {
        expect(getByTestId('new-posts-banner')).toBeTruthy();
      });
      expect(getByText('Você possui novos posts! Atualizar feed')).toBeTruthy();

      fireEvent.press(getByTestId('new-posts-banner'));

      await waitFor(() => {
        expect(getByText('Novo post em tempo real')).toBeTruthy();
      });
      expect(queryByTestId('new-posts-banner')).toBeNull();
      expect(mockedGetFeedPage).toHaveBeenCalledTimes(2);
    });
  });

  describe('Foreground sync', () => {
    it('refreshes feed when AppState transitions from background to active', async () => {
      const { getByText } = renderFeedScreen();

      await waitFor(() => {
        expect(getByText('Post inicial do feed')).toBeTruthy();
      });
      expect(mockedGetFeedPage).toHaveBeenCalledTimes(1);
      expect(appStateListener).not.toBeNull();

      await act(async () => {
        appStateListener?.('background');
      });
      await act(async () => {
        appStateListener?.('active');
      });

      await waitFor(() => {
        expect(mockedGetFeedPage).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('Post composer', () => {
    it('publishes online calling uploadCheckinMedia (when image attached) and createCheckin with confirmed storageKey', async () => {
      const uploadedAsset: MediaAssetResponse = {
        id: 'media-1',
        ownerId: BASE_USER.id,
        storageKey: 'checkins/2026/confirmed-key.webp',
        purpose: 'CHECKIN',
        url: 'https://cdn.example.com/confirmed-key.webp',
        detectedMimeType: 'image/webp',
        sizeBytes: 12345,
        status: 'CONFIRMED',
      };
      const createdCheckin: Checkin = {
        id: 'checkin-created-1',
        userId: BASE_USER.id,
        authorName: BASE_USER.name,
        authorUsername: BASE_USER.username,
        caption: 'Estudei grafos com foto!',
        mediaKeys: [uploadedAsset.storageKey],
        mediaUrls: ['https://cdn.example.com/confirmed-key.webp'],
        countsAsCheckin: true,
        likesCount: 0,
        commentsCount: 0,
        likedByCurrentUser: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockedUploadCheckinMedia.mockResolvedValue(uploadedAsset);
      mockedCreateCheckin.mockResolvedValue(createdCheckin);

      const { getByTestId, getByText } = renderFeedScreen({ isOnline: true });

      await waitFor(() => {
        expect(getByText('Post inicial do feed')).toBeTruthy();
      });

      fireEvent.press(getByTestId('inline-composer-open'));
      fireEvent.changeText(
        getByTestId('composer-caption-input'),
        'Estudei grafos com foto!',
      );

      await act(async () => {
        fireEvent.press(getByTestId('composer-gallery-button'));
      });

      await act(async () => {
        fireEvent.press(getByTestId('composer-submit-button'));
      });

      await waitFor(() => {
        expect(mockedUploadCheckinMedia).toHaveBeenCalledWith(
          'file:///mock-cache/gallery-photo.jpg',
          undefined,
          expect.any(Function),
        );
        expect(mockedCreateCheckin).toHaveBeenCalledWith(
          {
            communityId: null,
            caption: 'Estudei grafos com foto!',
            mediaKeys: ['checkins/2026/confirmed-key.webp'],
            countsAsCheckin: true,
          },
          expect.any(String),
        );
      });
    });

    it('queues checkin offline, closes modal, and shows OfflineQueueBanner + "Pendente de envio" badge', async () => {
      const { getByTestId, getAllByText, getByText, enqueueCheckinSpy, queryByTestId } =
        renderFeedScreen({ isOnline: false });

      await waitFor(() => {
        expect(getByText('Post inicial do feed')).toBeTruthy();
      });

      fireEvent.press(getByTestId('inline-composer-open'));
      fireEvent.changeText(
        getByTestId('composer-caption-input'),
        'Check-in feito no metrô sem sinal',
      );

      await act(async () => {
        fireEvent.press(getByTestId('composer-submit-button'));
      });

      await waitFor(() => {
        expect(enqueueCheckinSpy).toHaveBeenCalledTimes(1);
      });

      expect(mockedCreateCheckin).not.toHaveBeenCalled();
      expect(enqueueCheckinSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: {
            communityId: null,
            caption: 'Check-in feito no metrô sem sinal',
            countsAsCheckin: true,
          },
        }),
      );
      expect(alertSpy).toHaveBeenCalledWith(
        'Salvo na fila offline',
        expect.stringContaining('fila offline'),
      );
      expect(queryByTestId('composer-caption-input')).toBeNull();
      expect(getByTestId('offline-queue-banner')).toBeTruthy();
      expect(getAllByText('Pendente de envio').length).toBeGreaterThanOrEqual(2);
    });

    it('forces countsAsCheckin switch ON and disabled when a community is selected', async () => {
      const { getByTestId, getAllByText } = renderFeedScreen({ isOnline: true });

      await waitFor(() => {
        expect(getByTestId('subfeed-tab-comm-1')).toBeTruthy();
      });

      fireEvent.press(getByTestId('inline-composer-open'));

      const checkinSwitch = getByTestId('composer-checkin-switch');
      expect(checkinSwitch.props.value).toBe(true);
      expect(checkinSwitch.props.disabled).toBe(false);

      fireEvent(checkinSwitch, 'valueChange', false);
      expect(getByTestId('composer-checkin-switch').props.value).toBe(false);

      // Inside the modal, press the "Cálculo I" community pill
      const calculoPills = getAllByText('Cálculo I');
      fireEvent.press(calculoPills[calculoPills.length - 1]);

      const lockedSwitch = getByTestId('composer-checkin-switch');
      expect(lockedSwitch.props.value).toBe(true);
      expect(lockedSwitch.props.disabled).toBe(true);
    });
  });
});

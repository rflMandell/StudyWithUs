import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type {
  Checkin,
  Comment,
  LikeToggleResponse,
  PagedCommentsResponse,
  User,
} from '@studywithus/shared/types';

import { CommentSection } from '@/components/social/CommentSection';
import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  OfflineSyncContext,
  type OfflineSyncContextValue,
} from '@/context/OfflineSyncContext';
import { deleteCheckin, toggleCheckinLike } from '@/services/checkinService';
import {
  createComment,
  deleteComment,
  getComments,
  toggleCommentLike,
} from '@/services/commentService';
import type {
  EnqueueCommentInput,
  EnqueuePostLikeInput,
  OfflineAction,
  OfflineCommentAction,
  OfflinePostLikeAction,
} from '@/services/offlineQueue';
import { getPostById } from '@/services/resourceService';
import { lightColors, ThemeProvider } from '@/theme';

import PostDetailScreen from '../../app/posts/[postId]';

jest.mock('@/services/resourceService', () => {
  const actual = jest.requireActual<typeof import('@/services/resourceService')>(
    '@/services/resourceService',
  );
  return {
    ...actual,
    getPostById: jest.fn(),
  };
});

jest.mock('@/services/checkinService', () => ({
  deleteCheckin: jest.fn(),
  toggleCheckinLike: jest.fn(),
}));

jest.mock('@/services/commentService', () => {
  const actual = jest.requireActual<typeof import('@/services/commentService')>(
    '@/services/commentService',
  );
  return {
    ...actual,
    getComments: jest.fn(),
    createComment: jest.fn(),
    deleteComment: jest.fn(),
    toggleCommentLike: jest.fn(),
  };
});

const mockedGetPostById = jest.mocked(getPostById);
const mockedDeleteCheckin = jest.mocked(deleteCheckin);
const mockedToggleCheckinLike = jest.mocked(toggleCheckinLike);
const mockedGetComments = jest.mocked(getComments);
const mockedCreateComment = jest.mocked(createComment);
const mockedDeleteComment = jest.mocked(deleteComment);
const mockedToggleCommentLike = jest.mocked(toggleCommentLike);
const mockedUseLocalSearchParams = jest.mocked(useLocalSearchParams);
const mockedUseRouter = jest.mocked(useRouter);

const SELF_USER: User = {
  id: 'user-self-1',
  username: 'rafael.m',
  name: 'Rafael Mandel',
  email: 'rafael@studywithus.app',
  status: 'ACTIVE',
  lifetimePoints: 1450,
  currentStreak: 12,
  totalXp: 3200,
  level: 7,
  createdAt: '2025-01-01T00:00:00.000Z',
};

const SAMPLE_POST: Checkin = {
  id: 'post-123',
  userId: 'user-author-2',
  communityId: 'comm-calculo',
  caption: 'Resolvi todos os exercícios de integrais!',
  mediaUrls: ['https://cdn.example.com/integrais.webp'],
  likesCount: 15,
  commentsCount: 2,
  likedByCurrentUser: false,
  countsAsCheckin: true,
  createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  authorName: 'Ana Silva',
  authorUsername: 'ana.silva',
  authorLevel: 5,
  communityName: 'Cálculo I',
};

function makeComment(overrides: Partial<Comment> & { id: string; content: string }): Comment {
  return {
    checkinId: 'post-123',
    parentCommentId: null,
    author: {
      id: 'user-other-1',
      username: 'bia.s',
      name: 'Bia Souza',
      avatarUrl: null,
    },
    likesCount: 0,
    likedByCurrentUser: false,
    createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

function makeCommentsPage(
  content: Comment[],
  overrides: Partial<PagedCommentsResponse> = {},
): PagedCommentsResponse {
  return {
    content,
    page: 0,
    size: 50,
    totalElements: content.length,
    totalPages: 1,
    hasNext: false,
    ...overrides,
  };
}

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: SELF_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(async () => SELF_USER),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

interface RenderOptions {
  isOnline?: boolean;
  authValue?: AuthContextValue;
}

function renderWithSocialProviders(ui: React.ReactElement, options: RenderOptions = {}) {
  const { isOnline = true, authValue = createAuthValue() } = options;
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  const enqueuePostLikeSpy = jest.fn<
    OfflinePostLikeAction | null,
    [EnqueuePostLikeInput]
  >();
  const enqueueCommentSpy = jest.fn<
    OfflineCommentAction | null,
    [EnqueueCommentInput]
  >();

  function OfflineHarness({ children }: { children: React.ReactNode }) {
    const [actions, setActions] = useState<OfflineAction[]>([]);
    const seqRef = useRef(0);

    const enqueuePostLike = useCallback((input: EnqueuePostLikeInput) => {
      seqRef.current += 1;
      const nowIso = new Date().toISOString();
      const action: OfflinePostLikeAction = {
        id: `like-act-${seqRef.current}`,
        type: 'TOGGLE_POST_LIKE',
        idempotencyKey: `idem-like-${seqRef.current}`,
        status: 'pending',
        attempts: 0,
        nextRetryAt: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastError: null,
        checkinId: input.checkinId,
        desiredLiked: input.desiredLiked,
      };
      enqueuePostLikeSpy(input);
      setActions((prev) => [...prev, action]);
      return action;
    }, []);

    const enqueueComment = useCallback((input: EnqueueCommentInput) => {
      seqRef.current += 1;
      const nowIso = new Date().toISOString();
      const id = `comment-act-${seqRef.current}`;
      const action: OfflineCommentAction = {
        id,
        type: 'CREATE_COMMENT',
        idempotencyKey: `idem-comment-${seqRef.current}`,
        status: 'pending',
        attempts: 0,
        nextRetryAt: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastError: null,
        checkinId: input.checkinId,
        content: input.content,
        parentCommentId: input.parentCommentId ?? null,
        optimisticCommentId: `offline-${id}`,
        author: input.author,
        publishedComment: null,
      };
      enqueueCommentSpy(input);
      setActions((prev) => [...prev, action]);
      return action;
    }, []);

    const value = useMemo<OfflineSyncContextValue>(
      () => ({
        isOnline,
        isSyncing: false,
        actions,
        pendingCount: actions.filter((a) => a.status === 'pending').length,
        failedCount: 0,
        publishedCount: 0,
        enqueueCheckin: jest.fn(() => null),
        enqueueComment,
        enqueuePostLike,
        enqueueCommentLike: jest.fn(() => null),
        syncNow: jest.fn(async () => undefined),
        retryAction: jest.fn(async () => undefined),
        removeAction: jest.fn(),
        clearPublished: jest.fn(),
        saveDraft: jest.fn(() => null),
        loadDraft: () => null,
        clearDraft: jest.fn(),
      }),
      [actions, enqueueComment, enqueuePostLike],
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
            <OfflineHarness>{ui}</OfflineHarness>
          </AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

  return {
    ...utils,
    authValue,
    enqueuePostLikeSpy,
    enqueueCommentSpy,
  };
}

describe('PostDetailScreen & CommentSection', () => {
  const mockPush = jest.fn();
  const mockReplace = jest.fn();
  const mockBack = jest.fn();
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedUseLocalSearchParams.mockReturnValue({ postId: 'post-123' });
    mockedGetPostById.mockResolvedValue(SAMPLE_POST);
    mockedGetComments.mockResolvedValue(makeCommentsPage([]));
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  describe('PostDetailScreen', () => {
    it('optimistically toggles like and reconciles with server response', async () => {
      let resolveLike!: (value: LikeToggleResponse) => void;
      mockedToggleCheckinLike.mockReturnValue(
        new Promise<LikeToggleResponse>((resolve) => {
          resolveLike = resolve;
        }),
      );

      const { getByTestId, getByText } = renderWithSocialProviders(<PostDetailScreen />);

      await waitFor(() => {
        expect(getByText('15 curtidas')).toBeTruthy();
      });

      fireEvent.press(getByTestId('post-like-button'));

      // Optimistic increment immediately before server resolves
      expect(getByText('16 curtidas')).toBeTruthy();

      await act(async () => {
        resolveLike({ targetId: 'post-123', liked: true, likesCount: 20 });
      });

      await waitFor(() => {
        expect(getByText('20 curtidas')).toBeTruthy();
      });
      expect(mockedToggleCheckinLike).toHaveBeenCalledWith('post-123');
    });

    it('reverts optimistic like on HTTP 500 error', async () => {
      mockedToggleCheckinLike.mockRejectedValueOnce({ response: { status: 500 } });

      const { getByTestId, getByText } = renderWithSocialProviders(<PostDetailScreen />);

      await waitFor(() => {
        expect(getByText('15 curtidas')).toBeTruthy();
      });

      fireEvent.press(getByTestId('post-like-button'));
      expect(getByText('16 curtidas')).toBeTruthy();

      await waitFor(() => {
        expect(getByText('15 curtidas')).toBeTruthy();
      });
    });

    it('enqueues post like offline when !isOnline', async () => {
      const { getByTestId, getByText, enqueuePostLikeSpy } = renderWithSocialProviders(
        <PostDetailScreen />,
        { isOnline: false },
      );

      await waitFor(() => {
        expect(getByText('15 curtidas')).toBeTruthy();
      });

      fireEvent.press(getByTestId('post-like-button'));

      expect(getByText('16 curtidas')).toBeTruthy();
      expect(mockedToggleCheckinLike).not.toHaveBeenCalled();
      expect(enqueuePostLikeSpy).toHaveBeenCalledWith({
        checkinId: 'post-123',
        desiredLiked: true,
      });
    });

    it('opens ImageLightboxModal on media tap and closes with lightbox-close-button', async () => {
      const { getByTestId, queryByTestId } = renderWithSocialProviders(
        <PostDetailScreen />,
      );

      await waitFor(() => {
        expect(getByTestId('post-media-0')).toBeTruthy();
      });

      expect(queryByTestId('lightbox-close-button')).toBeNull();

      fireEvent.press(getByTestId('post-media-0'));
      await waitFor(() => {
        expect(getByTestId('lightbox-close-button')).toBeTruthy();
      });

      fireEvent.press(getByTestId('lightbox-close-button'));
      await waitFor(() => {
        expect(queryByTestId('lightbox-close-button')).toBeNull();
      });
    });

    it('hides delete-post-button for non-author', async () => {
      const { getByText, queryByTestId } = renderWithSocialProviders(<PostDetailScreen />);

      await waitFor(() => {
        expect(getByText('Ana Silva')).toBeTruthy();
      });

      expect(queryByTestId('delete-post-button')).toBeNull();
    });

    it('shows delete-post-button for author and calls deleteCheckin + refreshUser on confirm', async () => {
      mockedGetPostById.mockResolvedValue({
        ...SAMPLE_POST,
        userId: SELF_USER.id,
        authorName: SELF_USER.name,
        authorUsername: SELF_USER.username,
      });
      mockedDeleteCheckin.mockResolvedValue(undefined);

      const authValue = createAuthValue();
      const { getByTestId } = renderWithSocialProviders(<PostDetailScreen />, {
        authValue,
      });

      await waitFor(() => {
        expect(getByTestId('delete-post-button')).toBeTruthy();
      });

      fireEvent.press(getByTestId('delete-post-button'));

      expect(alertSpy).toHaveBeenCalledWith(
        'Excluir publicação',
        expect.any(String),
        expect.any(Array),
      );
      const buttons = alertSpy.mock.calls[0][2] as Array<{
        text: string;
        onPress?: () => void;
      }>;
      const confirmBtn = buttons.find((b) => b.text === 'Excluir');
      expect(confirmBtn?.onPress).toBeDefined();

      await act(async () => {
        confirmBtn?.onPress?.();
      });

      await waitFor(() => {
        expect(mockedDeleteCheckin).toHaveBeenCalledWith('post-123');
        expect(authValue.refreshUser).toHaveBeenCalledTimes(1);
        expect(mockBack).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('CommentSection', () => {
    it('renders nested threaded comments and replies based on parentCommentId', async () => {
      const parent = makeComment({
        id: 'c-1',
        content: 'Comentário principal',
      });
      const reply = makeComment({
        id: 'c-2',
        parentCommentId: 'c-1',
        content: 'Resposta ao principal',
        author: {
          id: 'user-other-2',
          username: 'joao.p',
          name: 'João Pedro',
          avatarUrl: null,
        },
      });
      mockedGetComments.mockResolvedValue(makeCommentsPage([parent, reply]));

      const { getByTestId, getByText } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={2} />,
      );

      await waitFor(() => {
        expect(getByText('Comentário principal')).toBeTruthy();
      });
      expect(getByTestId('comment-item-c-1')).toBeTruthy();
      expect(getByTestId('comment-item-c-2')).toBeTruthy();
      expect(getByText('Resposta ao principal')).toBeTruthy();
      expect(getByText('Comentários (2)')).toBeTruthy();
    });

    it('creates a top-level comment online', async () => {
      mockedCreateComment.mockResolvedValue(
        makeComment({
          id: 'c-new',
          content: 'Excelente resumo!',
          author: {
            id: SELF_USER.id,
            username: SELF_USER.username,
            name: SELF_USER.name,
            avatarUrl: null,
          },
        }),
      );

      const { getByTestId, getByText } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={0} />,
      );

      await waitFor(() => {
        expect(getByTestId('comment-input')).toBeTruthy();
      });

      fireEvent.changeText(getByTestId('comment-input'), 'Excelente resumo!');
      await act(async () => {
        fireEvent.press(getByTestId('comment-submit-button'));
      });

      await waitFor(() => {
        expect(mockedCreateComment).toHaveBeenCalledWith('post-123', {
          content: 'Excelente resumo!',
          parentCommentId: null,
        });
        expect(getByText('Excelente resumo!')).toBeTruthy();
      });
    });

    it('replies to a comment showing "Respondendo a @..." chip and sending parentCommentId', async () => {
      const parent = makeComment({
        id: 'c-1',
        content: 'Dúvida sobre derivadas',
        author: {
          id: 'user-other-1',
          username: 'maria.c',
          name: 'Maria Clara',
          avatarUrl: null,
        },
      });
      mockedGetComments.mockResolvedValue(makeCommentsPage([parent]));
      mockedCreateComment.mockResolvedValue(
        makeComment({
          id: 'c-reply-1',
          parentCommentId: 'c-1',
          content: 'Posso ajudar nisso!',
          author: {
            id: SELF_USER.id,
            username: SELF_USER.username,
            name: SELF_USER.name,
            avatarUrl: null,
          },
        }),
      );

      const { getByTestId, getByText } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={1} />,
      );

      await waitFor(() => {
        expect(getByTestId('comment-reply-c-1')).toBeTruthy();
      });

      fireEvent.press(getByTestId('comment-reply-c-1'));
      expect(getByText('Respondendo a @maria.c')).toBeTruthy();

      fireEvent.changeText(getByTestId('comment-input'), 'Posso ajudar nisso!');
      await act(async () => {
        fireEvent.press(getByTestId('comment-submit-button'));
      });

      await waitFor(() => {
        expect(mockedCreateComment).toHaveBeenCalledWith('post-123', {
          content: 'Posso ajudar nisso!',
          parentCommentId: 'c-1',
        });
        expect(getByText('Posso ajudar nisso!')).toBeTruthy();
      });
    });

    it('likes and unlikes a comment optimistically', async () => {
      mockedGetComments.mockResolvedValue(
        makeCommentsPage([
          makeComment({
            id: 'c-1',
            content: 'Comentário curtível',
            likesCount: 2,
            likedByCurrentUser: false,
          }),
        ]),
      );
      mockedToggleCommentLike
        .mockResolvedValueOnce({ targetId: 'c-1', liked: true, likesCount: 3 })
        .mockResolvedValueOnce({ targetId: 'c-1', liked: false, likesCount: 2 });

      const { getByTestId, getByText } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={1} />,
      );

      await waitFor(() => {
        expect(getByTestId('comment-like-c-1')).toBeTruthy();
      });
      expect(getByText('2')).toBeTruthy();

      await act(async () => {
        fireEvent.press(getByTestId('comment-like-c-1'));
      });
      await waitFor(() => {
        expect(getByText('3')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByTestId('comment-like-c-1'));
      });
      await waitFor(() => {
        expect(getByText('2')).toBeTruthy();
      });
      expect(mockedToggleCommentLike).toHaveBeenCalledTimes(2);
    });

    it('deletes own comment and cascade-removes descendant replies', async () => {
      const ownParent = makeComment({
        id: 'c-own',
        content: 'Meu comentário pai',
        author: {
          id: SELF_USER.id,
          username: SELF_USER.username,
          name: SELF_USER.name,
          avatarUrl: null,
        },
      });
      const childReply = makeComment({
        id: 'c-child',
        parentCommentId: 'c-own',
        content: 'Resposta filha',
      });
      const grandchildReply = makeComment({
        id: 'c-grandchild',
        parentCommentId: 'c-child',
        content: 'Resposta neta',
      });
      const unrelated = makeComment({
        id: 'c-other',
        content: 'Outro comentário mantido',
      });

      mockedGetComments.mockResolvedValue(
        makeCommentsPage([ownParent, childReply, grandchildReply, unrelated]),
      );
      mockedDeleteComment.mockResolvedValue(undefined);

      const { getByTestId, getByText, queryByText } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={4} />,
      );

      await waitFor(() => {
        expect(getByTestId('comment-delete-c-own')).toBeTruthy();
      });

      fireEvent.press(getByTestId('comment-delete-c-own'));

      const buttons = alertSpy.mock.calls[0][2] as Array<{
        text: string;
        onPress?: () => void;
      }>;
      const confirmBtn = buttons.find((b) => b.text === 'Excluir');
      await act(async () => {
        confirmBtn?.onPress?.();
      });

      await waitFor(() => {
        expect(mockedDeleteComment).toHaveBeenCalledWith('c-own');
        expect(queryByText('Meu comentário pai')).toBeNull();
      });

      expect(queryByText('Resposta filha')).toBeNull();
      expect(queryByText('Resposta neta')).toBeNull();
      expect(getByText('Outro comentário mantido')).toBeTruthy();
      expect(getByText('Comentários (1)')).toBeTruthy();
    });

    it('loads more comments via load-more-comments-button when hasNext is true', async () => {
      mockedGetComments
        .mockResolvedValueOnce(
          makeCommentsPage([makeComment({ id: 'c-1', content: 'Página 1' })], {
            page: 0,
            totalElements: 2,
            totalPages: 2,
            hasNext: true,
          }),
        )
        .mockResolvedValueOnce(
          makeCommentsPage([makeComment({ id: 'c-2', content: 'Página 2' })], {
            page: 1,
            totalElements: 2,
            totalPages: 2,
            hasNext: false,
          }),
        );

      const { getByTestId, getByText, queryByTestId } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={2} />,
      );

      await waitFor(() => {
        expect(getByTestId('load-more-comments-button')).toBeTruthy();
      });
      expect(getByText('Página 1')).toBeTruthy();

      await act(async () => {
        fireEvent.press(getByTestId('load-more-comments-button'));
      });

      await waitFor(() => {
        expect(getByText('Página 2')).toBeTruthy();
      });

      expect(mockedGetComments).toHaveBeenNthCalledWith(1, 'post-123', 0, 50);
      expect(mockedGetComments).toHaveBeenNthCalledWith(2, 'post-123', 1, 50);
      expect(queryByTestId('load-more-comments-button')).toBeNull();
    });

    it('highlights the focused comment', async () => {
      mockedGetComments.mockResolvedValue(
        makeCommentsPage([
          makeComment({ id: 'c-normal', content: 'Normal' }),
          makeComment({ id: 'c-focus', content: 'Em foco' }),
        ]),
      );

      const { getByTestId } = renderWithSocialProviders(
        <CommentSection
          checkinId="post-123"
          initialCount={2}
          focusedCommentId="c-focus"
        />,
      );

      await waitFor(() => {
        expect(getByTestId('comment-item-c-focus')).toBeTruthy();
      });

      const focusedStyle = StyleSheet.flatten(
        getByTestId('comment-item-c-focus').props.style,
      );
      const normalStyle = StyleSheet.flatten(
        getByTestId('comment-item-c-normal').props.style,
      );

      expect(focusedStyle.backgroundColor).toBe(lightColors.primaryLight);
      expect(focusedStyle.borderColor).toBe(lightColors.primary);
      expect(normalStyle.backgroundColor).toBe(lightColors.bgSecondary);
    });

    it('enqueues comment offline when !isOnline and displays "Pendente de envio" badge', async () => {
      const { getByTestId, getByText, enqueueCommentSpy } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={0} />,
        { isOnline: false },
      );

      await waitFor(() => {
        expect(getByTestId('comment-input')).toBeTruthy();
      });

      fireEvent.changeText(getByTestId('comment-input'), 'Comentário offline');
      await act(async () => {
        fireEvent.press(getByTestId('comment-submit-button'));
      });

      await waitFor(() => {
        expect(enqueueCommentSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            checkinId: 'post-123',
            content: 'Comentário offline',
            parentCommentId: null,
          }),
        );
        expect(getByText('Comentário offline')).toBeTruthy();
        expect(getByText('Pendente de envio')).toBeTruthy();
      });
      expect(mockedCreateComment).not.toHaveBeenCalled();
    });

    it('hides comment input and reply button and shows member notice when isMember is false', async () => {
      mockedGetComments.mockResolvedValue(
        makeCommentsPage([makeComment({ id: 'c-1', content: 'Comentário existente' })]),
      );

      const { getByText, queryByTestId } = renderWithSocialProviders(
        <CommentSection checkinId="post-123" initialCount={1} isMember={false} />,
      );

      await waitFor(() => {
        expect(getByText('Comentário existente')).toBeTruthy();
      });

      expect(queryByTestId('comment-input')).toBeNull();
      expect(queryByTestId('comment-submit-button')).toBeNull();
      expect(queryByTestId('comment-reply-c-1')).toBeNull();
      expect(
        getByText('Apenas membros da comunidade podem comentar neste check-in.'),
      ).toBeTruthy();
    });
  });
});

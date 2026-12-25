import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Heart, MessageSquareReply, Send, Trash2, X } from 'lucide-react-native';
import type { Comment } from '@studywithus/shared/types';
import { formatRelativeTime } from '@studywithus/shared/utils';

import { Badge, Button, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import { extractApiError } from '@/services/authService';
import {
  buildCommentTree,
  collectDescendantCommentIds,
  createComment,
  deleteComment,
  getComments,
  toggleCommentLike,
} from '@/services/commentService';
import {
  OFFLINE_STATUS_LABELS,
  type OfflineAction,
  type OfflineCommentAction,
} from '@/services/offlineQueue';
import { useTheme } from '@/theme';

const PAGE_SIZE = 50;

export interface CommentSectionProps {
  checkinId: string;
  initialCount?: number;
  focusedCommentId?: string | null;
  isMember?: boolean;
  onCountChange?: (nextCount: number) => void;
}

interface DisplayComment extends Comment {
  offlineStatus?: OfflineAction['status'];
  offlineActionId?: string;
}

function isCommentAction(action: OfflineAction): action is OfflineCommentAction {
  return action.type === 'CREATE_COMMENT';
}

function isTransientError(error: unknown): boolean {
  const { status } = extractApiError(error);
  return status === undefined || status >= 500 || status === 408 || status === 429;
}

export function CommentSection({
  checkinId,
  initialCount,
  focusedCommentId = null,
  isMember = true,
  onCountChange,
}: CommentSectionProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const { user } = useAuth();
  const offlineSync = useOfflineSync();

  const [serverComments, setServerComments] = useState<Comment[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    username: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [totalCount, setTotalCount] = useState<number>(initialCount ?? 0);

  const loadComments = useCallback(
    async (nextPage: number, append: boolean) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setErrorMessage(null);

      try {
        const response = await getComments(checkinId, nextPage, PAGE_SIZE);
        setServerComments((current) => {
          if (!append) {
            return response.content;
          }
          const seen = new Set(current.map((comment) => comment.id));
          const merged = [...current];
          for (const comment of response.content) {
            if (!seen.has(comment.id)) {
              seen.add(comment.id);
              merged.push(comment);
            }
          }
          return merged;
        });
        setPage(response.page);
        setHasNext(response.hasNext);
        setTotalCount(response.totalElements);
        onCountChange?.(response.totalElements);
      } catch (error) {
        setErrorMessage(
          extractApiError(error, 'Não foi possível carregar os comentários.').message
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [checkinId, onCountChange]
  );

  useEffect(() => {
    void loadComments(0, false);
  }, [loadComments]);

  const mergedComments = useMemo<DisplayComment[]>(() => {
    const serverIds = new Set(serverComments.map((comment) => comment.id));
    const pendingComments: DisplayComment[] = [];

    for (const action of offlineSync.actions) {
      if (!isCommentAction(action)) {
        continue;
      }
      if (action.status === 'published') {
        continue;
      }
      if (action.checkinId !== checkinId) {
        continue;
      }
      const publishedId = action.publishedComment?.id;
      if (publishedId && serverIds.has(publishedId)) {
        continue;
      }

      pendingComments.push({
        id: action.optimisticCommentId,
        checkinId,
        parentCommentId: action.parentCommentId ?? null,
        author: action.author,
        content: action.content,
        likesCount: 0,
        likedByCurrentUser: false,
        createdAt: action.createdAt,
        updatedAt: action.createdAt,
        offlineStatus: action.status,
        offlineActionId: action.id,
      });
    }

    return [...serverComments, ...pendingComments];
  }, [checkinId, offlineSync.actions, serverComments]);

  const tree = useMemo(
    () => buildCommentTree(mergedComments),
    [mergedComments]
  );

  const handleToggleLike = useCallback(
    async (comment: DisplayComment) => {
      if (comment.offlineStatus) {
        return;
      }

      const prevLiked = Boolean(comment.likedByCurrentUser);
      const prevCount = comment.likesCount ?? 0;
      const nextLiked = !prevLiked;
      const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

      setServerComments((current) =>
        current.map((item) =>
          item.id === comment.id
            ? { ...item, likedByCurrentUser: nextLiked, likesCount: nextCount }
            : item
        )
      );

      if (!offlineSync.isOnline) {
        const queued = offlineSync.enqueueCommentLike({
          checkinId,
          commentId: comment.id,
          desiredLiked: nextLiked,
        });
        if (!queued) {
          setServerComments((current) =>
            current.map((item) =>
              item.id === comment.id
                ? { ...item, likedByCurrentUser: prevLiked, likesCount: prevCount }
                : item
            )
          );
        }
        return;
      }

      try {
        const result = await toggleCommentLike(comment.id);
        setServerComments((current) =>
          current.map((item) =>
            item.id === comment.id
              ? {
                  ...item,
                  likedByCurrentUser: result.liked,
                  likesCount: result.likesCount,
                }
              : item
          )
        );
      } catch (error) {
        if (isTransientError(error)) {
          const queued = offlineSync.enqueueCommentLike({
            checkinId,
            commentId: comment.id,
            desiredLiked: nextLiked,
          });
          if (queued) {
            return;
          }
        }
        setServerComments((current) =>
          current.map((item) =>
            item.id === comment.id
              ? { ...item, likedByCurrentUser: prevLiked, likesCount: prevCount }
              : item
          )
        );
      }
    },
    [checkinId, offlineSync]
  );

  const handleDelete = useCallback(
    (comment: DisplayComment) => {
      if (comment.offlineStatus) {
        return;
      }

      Alert.alert(
        'Excluir comentário',
        'Deseja excluir este comentário e suas respostas?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Excluir',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await deleteComment(comment.id);
                  setServerComments((current) => {
                    const removedIds = collectDescendantCommentIds(
                      comment.id,
                      current
                    );
                    const next = current.filter((item) => !removedIds.has(item.id));
                    const nextTotal = Math.max(0, totalCount - removedIds.size);
                    setTotalCount(nextTotal);
                    onCountChange?.(nextTotal);
                    return next;
                  });
                } catch (error) {
                  setErrorMessage(
                    extractApiError(
                      error,
                      'Não foi possível excluir o comentário.'
                    ).message
                  );
                }
              })();
            },
          },
        ]
      );
    },
    [onCountChange, totalCount]
  );

  const handleSubmit = useCallback(async () => {
    const trimmed = inputValue.trim();
    if (!trimmed || isSubmitting) {
      return;
    }

    const parentCommentId = replyTarget?.id ?? null;
    setIsSubmitting(true);
    setErrorMessage(null);

    const currentAuthor = {
      id: user?.id ?? '',
      username: user?.username ?? 'voce',
      name: user?.name ?? 'Você',
      avatarUrl: user?.avatarUrl ?? null,
    };

    try {
      if (!offlineSync.isOnline) {
        offlineSync.enqueueComment({
          checkinId,
          content: trimmed,
          parentCommentId,
          author: currentAuthor,
        });
        setInputValue('');
        setReplyTarget(null);
        const nextTotal = totalCount + 1;
        setTotalCount(nextTotal);
        onCountChange?.(nextTotal);
        return;
      }

      const created = await createComment(checkinId, {
        content: trimmed,
        parentCommentId,
      });
      setServerComments((current) => [...current, created]);
      setInputValue('');
      setReplyTarget(null);
      const nextTotal = totalCount + 1;
      setTotalCount(nextTotal);
      onCountChange?.(nextTotal);
    } catch (error) {
      if (isTransientError(error)) {
        const queued = offlineSync.enqueueComment({
          checkinId,
          content: trimmed,
          parentCommentId,
          author: currentAuthor,
        });
        if (queued) {
          setInputValue('');
          setReplyTarget(null);
          const nextTotal = totalCount + 1;
          setTotalCount(nextTotal);
          onCountChange?.(nextTotal);
          return;
        }
        setErrorMessage('Não foi possível salvar o comentário offline.');
      } else {
        setErrorMessage(
          extractApiError(error, 'Não foi possível enviar o comentário.').message
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    checkinId,
    inputValue,
    isSubmitting,
    offlineSync,
    onCountChange,
    replyTarget?.id,
    totalCount,
    user,
  ]);

  const renderCommentNode = (comment: DisplayComment, depth: number): React.ReactNode => {
    const replies = (tree.repliesByParent.get(comment.id) ?? []) as DisplayComment[];
    const isFocused = focusedCommentId === comment.id;
    const isOwner = Boolean(user?.id && comment.author.id === user.id);
    const liked = Boolean(comment.likedByCurrentUser);
    const authorInitial =
      comment.author.name?.trim().charAt(0).toUpperCase() ||
      comment.author.username?.trim().charAt(0).toUpperCase() ||
      'E';

    return (
      <View
        key={comment.id}
        style={
          depth > 0
            ? [
                styles.replyIndent,
                {
                  borderLeftColor: colors.borderStrong,
                  paddingLeft: spacing.md,
                },
              ]
            : undefined
        }
      >
        <View
          testID={`comment-item-${comment.id}`}
          style={[
            styles.commentCard,
            {
              borderRadius: radii.md,
              padding: spacing.sm,
              backgroundColor: isFocused ? colors.primaryLight : colors.bgSecondary,
              borderColor: isFocused ? colors.primary : colors.border,
            },
          ]}
        >
          <View style={[styles.commentHeader, { gap: spacing.xs }]}>
            {comment.author.avatarUrl ? (
              <Image
                source={{ uri: comment.author.avatarUrl }}
                style={styles.avatar}
              />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: colors.lavenderSoft },
                ]}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontFamily: typography.families.sansBold,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  {authorInitial}
                </Text>
              </View>
            )}

            <View style={{ flex: 1 }}>
              <View style={[styles.authorLine, { gap: spacing.xs }]}>
                <Text variant="label" numberOfLines={1}>
                  {comment.author.name}
                </Text>
                <Text variant="caption" numberOfLines={1}>
                  @{comment.author.username}
                </Text>
              </View>
              <Text variant="caption">{formatRelativeTime(comment.createdAt)}</Text>
            </View>

            {comment.offlineStatus ? (
              <Badge
                label={
                  OFFLINE_STATUS_LABELS[comment.offlineStatus] ?? comment.offlineStatus
                }
                variant={comment.offlineStatus === 'failed' ? 'danger' : 'warning'}
              />
            ) : null}
          </View>

          <Text variant="body" style={{ fontSize: typography.sizes.sm }}>
            {comment.content}
          </Text>

          <View style={[styles.commentActions, { gap: spacing.md }]}>
            <Pressable
              testID={`comment-like-${comment.id}`}
              accessibilityRole="button"
              accessibilityLabel={liked ? 'Descurtir comentário' : 'Curtir comentário'}
              onPress={() => void handleToggleLike(comment)}
              style={styles.actionItem}
            >
              <Heart
                size={14}
                color={liked ? colors.danger : colors.textMuted}
                fill={liked ? colors.danger : 'transparent'}
              />
              <Text
                variant="caption"
                color={liked ? colors.danger : colors.textMuted}
              >
                {comment.likesCount ?? 0}
              </Text>
            </Pressable>

            {isMember !== false && !comment.offlineStatus ? (
              <Pressable
                testID={`comment-reply-${comment.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Responder a @${comment.author.username}`}
                onPress={() =>
                  setReplyTarget({
                    id: comment.id,
                    username: comment.author.username,
                  })
                }
                style={styles.actionItem}
              >
                <MessageSquareReply size={14} color={colors.textMuted} />
                <Text variant="caption">Responder</Text>
              </Pressable>
            ) : null}

            {isOwner && !comment.offlineStatus ? (
              <Pressable
                testID={`comment-delete-${comment.id}`}
                accessibilityRole="button"
                accessibilityLabel="Excluir comentário"
                onPress={() => handleDelete(comment)}
                style={styles.actionItem}
              >
                <Trash2 size={14} color={colors.danger} />
                <Text variant="caption" color={colors.danger}>
                  Excluir
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {replies.length > 0 ? (
          <View style={{ marginTop: spacing.xs, gap: spacing.xs }}>
            {replies.map((reply) => renderCommentNode(reply, depth + 1))}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="h3">Comentários ({totalCount})</Text>

      {errorMessage ? (
        <View
          style={[
            styles.errorBox,
            {
              borderRadius: radii.sm,
              backgroundColor: colors.dangerLight,
              borderColor: colors.dangerBorder,
              padding: spacing.sm,
            },
          ]}
        >
          <Text variant="caption" color={colors.dangerText}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : tree.topLevel.length === 0 ? (
        <Text variant="bodyMuted">Seja o primeiro a comentar.</Text>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {(tree.topLevel as DisplayComment[]).map((comment) =>
            renderCommentNode(comment, 0)
          )}
        </View>
      )}

      {hasNext ? (
        <Button
          testID="load-more-comments-button"
          title="Carregar mais comentários"
          variant="secondary"
          size="sm"
          loading={isLoadingMore}
          onPress={() => void loadComments(page + 1, true)}
        />
      ) : null}

      {isMember === false ? (
        <View
          style={[
            styles.memberNotice,
            {
              borderRadius: radii.md,
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              padding: spacing.md,
            },
          ]}
        >
          <Text variant="bodyMuted">
            Apenas membros da comunidade podem comentar neste check-in.
          </Text>
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {replyTarget ? (
            <View
              style={[
                styles.replyChip,
                {
                  borderRadius: radii.pill,
                  backgroundColor: colors.primaryLight,
                  borderColor: colors.borderStrong,
                },
              ]}
            >
              <Text variant="caption" color={colors.primary}>
                Respondendo a @{replyTarget.username}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar resposta"
                onPress={() => setReplyTarget(null)}
                hitSlop={6}
              >
                <X size={14} color={colors.primary} />
              </Pressable>
            </View>
          ) : null}

          <View style={[styles.inputRow, { gap: spacing.sm }]}>
            <TextInput
              testID="comment-input"
              value={inputValue}
              onChangeText={setInputValue}
              placeholder={
                replyTarget
                  ? `Responder a @${replyTarget.username}...`
                  : 'Escreva um comentário...'
              }
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  borderRadius: radii.pill,
                  borderColor: colors.border,
                  backgroundColor: colors.bgSecondary,
                  color: colors.textMain,
                  fontFamily: typography.families.sansRegular,
                  fontSize: typography.sizes.sm,
                  paddingHorizontal: spacing.md,
                },
              ]}
              returnKeyType="send"
              onSubmitEditing={() => void handleSubmit()}
            />

            <Pressable
              testID="comment-submit-button"
              accessibilityRole="button"
              accessibilityLabel="Enviar comentário"
              disabled={!inputValue.trim() || isSubmitting}
              onPress={() => void handleSubmit()}
              style={({ pressed }) => [
                styles.sendButton,
                {
                  borderRadius: radii.pill,
                  backgroundColor: colors.primarySolid,
                  opacity:
                    !inputValue.trim() || isSubmitting ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Send size={16} color={colors.textInverse} />
              )}
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loadingState: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  replyIndent: {
    marginLeft: 16,
    borderLeftWidth: 2,
  },
  commentCard: {
    borderWidth: 1,
    gap: 6,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  avatarFallback: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 2,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  memberNotice: {
    borderWidth: 1,
  },
  replyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
  },
  sendButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

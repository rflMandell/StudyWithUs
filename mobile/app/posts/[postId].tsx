import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Heart,
  MessageCircle,
  Users,
} from 'lucide-react-native';
import type { Checkin } from '@studywithus/shared/types';
import { formatRelativeTime } from '@studywithus/shared/utils';

import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import { getPostById, ResourceNotFoundError } from '@/services/resourceService';
import { useTheme } from '@/theme';

interface ErrorState {
  title: string;
  message: string;
}

function getInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) {
    return 'SW';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolvePostError(error: unknown): ErrorState {
  if (error instanceof ResourceNotFoundError) {
    return {
      title: 'Publicação não encontrada',
      message: 'Essa publicação pode ter sido removida ou o link está incorreto.',
    };
  }
  const extracted = extractApiError(
    error,
    'Não foi possível carregar a publicação. Verifique sua conexão e tente novamente.',
  );
  if (extracted.status === 404) {
    return {
      title: 'Publicação não encontrada',
      message: 'Essa publicação pode ter sido removida ou o link está incorreto.',
    };
  }
  if (extracted.status === 403) {
    return {
      title: 'Acesso restrito',
      message: 'Você não tem permissão para visualizar esta publicação.',
    };
  }
  if (!extracted.status) {
    return {
      title: 'Sem conexão',
      message: 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.',
    };
  }
  return {
    title: 'Erro ao carregar',
    message: extracted.message,
  };
}

export default function PostDetailScreen() {
  const router = useRouter();
  const { postId, commentId } = useLocalSearchParams<{
    postId?: string;
    commentId?: string;
  }>();
  const { colors, radii, spacing } = useTheme();

  const [post, setPost] = useState<Checkin | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorState | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const trimmedPostId = (postId ?? '').trim();
  const trimmedCommentId = (commentId ?? '').trim();

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  }, [router]);

  const handleGoHome = useCallback(() => {
    router.replace('/(tabs)' as Href);
  }, [router]);

  const handleRetry = useCallback(() => {
    setRetryToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadPost() {
      if (!trimmedPostId) {
        setPost(null);
        setError({
          title: 'Publicação não encontrada',
          message: 'O identificador da publicação não foi informado.',
        });
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const data = await getPostById(trimmedPostId);
        if (!cancelled) {
          setPost(data);
        }
      } catch (err) {
        if (!cancelled) {
          setPost(null);
          setError(resolvePostError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadPost();

    return () => {
      cancelled = true;
    };
  }, [trimmedPostId, retryToken]);

  const header = (
    <View style={[styles.header, { gap: spacing.md }]}>
      <Button
        testID="back-button"
        title="Voltar"
        variant="ghost"
        size="sm"
        leftIcon={<ArrowLeft size={16} color={colors.primary} />}
        onPress={handleBack}
      />
      <Text variant="h3" style={styles.headerTitle} numberOfLines={1}>
        Publicação
      </Text>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (loading) {
    return (
      <ScreenContainer scrollable={false}>
        {header}
        <View style={[styles.centerState, { gap: spacing.md }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Carregando...</Text>
        </View>
      </ScreenContainer>
    );
  }

  if (error || !post) {
    const activeError = error ?? {
      title: 'Publicação não encontrada',
      message: 'Não foi possível localizar os dados desta publicação.',
    };
    return (
      <ScreenContainer scrollable={false}>
        {header}
        <View style={styles.centerState}>
          <Card
            accessibilityRole="alert"
            variant="secondary"
            style={[
              styles.errorCard,
              {
                borderColor: colors.dangerBorder,
                backgroundColor: colors.dangerLight,
                gap: spacing.md,
              },
            ]}
          >
            <AlertCircle size={28} color={colors.danger} />
            <Text variant="h3" color={colors.dangerText} style={styles.centeredText}>
              {activeError.title}
            </Text>
            <Text variant="bodyMuted" color={colors.dangerText} style={styles.centeredText}>
              {activeError.message}
            </Text>
            <View style={[styles.errorActions, { gap: spacing.sm }]}>
              <Button
                testID="retry-button"
                title="Tentar novamente"
                variant="primary"
                fullWidth
                onPress={handleRetry}
              />
              <Button
                testID="go-home-button"
                title="Ir para o início"
                variant="secondary"
                fullWidth
                onPress={handleGoHome}
              />
            </View>
          </Card>
        </View>
      </ScreenContainer>
    );
  }

  const authorDisplayName = post.authorName?.trim() || post.authorUsername?.trim() || 'Estudante';
  const authorUsername = post.authorUsername?.trim() || null;
  const relativeTime = formatRelativeTime(post.createdAt);
  const likesCount = post.likesCount ?? 0;
  const commentsCount = post.commentsCount ?? 0;
  const mediaUrls = (post.mediaUrls ?? []).filter((url) => url.trim().length > 0);

  const openAuthorProfile = () => {
    if (authorUsername) {
      router.push(`/u/${encodeURIComponent(authorUsername)}` as Href);
    }
  };

  const openCommunity = () => {
    if (post.communityId) {
      router.push(`/communities/${encodeURIComponent(post.communityId)}` as Href);
    }
  };

  return (
    <ScreenContainer>
      {header}

      {trimmedCommentId ? (
        <View
          testID="focused-comment-banner"
          style={[
            styles.commentBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <MessageCircle size={18} color={colors.primary} />
          <View style={styles.flexOne}>
            <Text variant="label" color={colors.primary}>
              Comentário em destaque
            </Text>
            <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
              Link direto para o comentário #{trimmedCommentId}
            </Text>
          </View>
        </View>
      ) : null}

      <Card variant="elevated" style={{ gap: spacing.md }}>
        {/* Author Row */}
        <Pressable
          disabled={!authorUsername}
          accessibilityRole={authorUsername ? 'button' : 'none'}
          accessibilityLabel={
            authorUsername ? `Ver perfil de ${authorDisplayName}` : undefined
          }
          onPress={openAuthorProfile}
          style={({ pressed }) => [
            styles.authorRow,
            {
              gap: spacing.md,
              opacity: authorUsername && pressed ? 0.75 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text variant="label" color={colors.primary}>
              {getInitials(authorDisplayName)}
            </Text>
          </View>

          <View style={styles.flexOne}>
            <View style={[styles.nameRow, { gap: spacing.xs }]}>
              <Text variant="label" numberOfLines={1}>
                {authorDisplayName}
              </Text>
              {post.authorLevel != null ? (
                <Badge label={`Nível ${post.authorLevel}`} variant="primary" />
              ) : null}
            </View>
            <View style={[styles.metaRow, { gap: spacing.sm }]}>
              {authorUsername ? (
                <Text variant="caption" color={colors.primary}>
                  @{authorUsername}
                </Text>
              ) : null}
              {relativeTime ? (
                <View style={styles.inlineMeta}>
                  <Clock size={12} color={colors.textMuted} />
                  <Text variant="caption">{relativeTime}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>

        {/* Badges: Title & Community Pill */}
        <View style={[styles.badgesRow, { gap: spacing.sm }]}>
          {post.countsAsCheckin ? (
            <Badge
              label="Check-in de estudo"
              variant="success"
              icon={<CheckCircle2 size={12} color={colors.success} />}
            />
          ) : null}

          {post.authorTitle ? (
            <Badge
              label={post.authorTitle}
              variant="neutral"
              icon={<Award size={12} color={colors.textMuted} />}
            />
          ) : null}

          {post.communityId ? (
            <Pressable
              testID="community-pill"
              accessibilityRole="button"
              accessibilityLabel={`Abrir comunidade ${post.communityName ?? ''}`}
              onPress={openCommunity}
              style={({ pressed }) => ({
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Badge
                label={post.communityName?.trim() || 'Ver comunidade'}
                variant="primary"
                icon={<Users size={12} color={colors.primary} />}
              />
            </Pressable>
          ) : null}
        </View>

        {/* Post Caption */}
        {post.caption && post.caption.trim().length > 0 ? (
          <Text variant="body">{post.caption.trim()}</Text>
        ) : (
          <Text variant="bodyMuted">Sem legenda nesta publicação.</Text>
        )}

        {/* Media Attachments */}
        {mediaUrls.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {mediaUrls.map((url, index) => (
              <Image
                key={`${url}-${index}`}
                source={{ uri: url }}
                style={[
                  styles.mediaImage,
                  {
                    borderRadius: radii.md,
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                  },
                ]}
                resizeMode="cover"
                accessibilityLabel={`Anexo ${index + 1} da publicação`}
              />
            ))}
          </View>
        ) : null}

        {/* Stats Footer */}
        <View
          style={[
            styles.statsFooter,
            {
              borderTopColor: colors.border,
              paddingTop: spacing.md,
              gap: spacing.lg,
            },
          ]}
        >
          <View style={styles.statItem}>
            <Heart
              size={18}
              color={post.likedByCurrentUser ? colors.danger : colors.textMuted}
              fill={post.likedByCurrentUser ? colors.danger : 'transparent'}
            />
            <Text variant="label" color={post.likedByCurrentUser ? colors.danger : colors.textMuted}>
              {likesCount} {likesCount === 1 ? 'curtida' : 'curtidas'}
            </Text>
          </View>

          <View style={styles.statItem}>
            <MessageCircle size={18} color={colors.textMuted} />
            <Text variant="label" color={colors.textMuted}>
              {commentsCount} {commentsCount === 1 ? 'comentário' : 'comentários'}
            </Text>
          </View>
        </View>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 72,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorCard: {
    width: '100%',
    alignItems: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  errorActions: {
    width: '100%',
    marginTop: 4,
  },
  commentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  flexOne: {
    flex: 1,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 2,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  mediaImage: {
    width: '100%',
    height: 220,
    borderWidth: 1,
  },
  statsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});

import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Heart, MessageCircle, RotateCcw } from 'lucide-react-native';
import type { FeedItem } from '@studywithus/shared/types';
import { formatRelativeTime, getAvatarBorderColor } from '@studywithus/shared/utils';

import { Badge, Card, Text } from '@/components/ui';
import { OFFLINE_STATUS_LABELS, type OfflineAction } from '@/services/offlineQueue';
import { useTheme } from '@/theme';

export interface FeedPostCardProps {
  item: FeedItem;
  offlineStatus?: OfflineAction['status'];
  offlineError?: string | null;
  onPressPost?: (postId: string) => void;
  onPressAuthor?: (usernameOrId: string) => void;
  onPressCommunity?: (communityId: string) => void;
  onPressImage?: (urls: string[], index: number) => void;
  onToggleLike?: (item: FeedItem) => void;
  onRetryOffline?: () => void;
}

export function FeedPostCard({
  item,
  offlineStatus,
  offlineError,
  onPressPost,
  onPressAuthor,
  onPressCommunity,
  onPressImage,
  onToggleLike,
  onRetryOffline,
}: FeedPostCardProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const borderColor = getAvatarBorderColor(item.authorAvatarBorder);
  const authorName = item.authorName || item.authorUsername || 'Estudante';
  const authorHandle = item.authorUsername ? `@${item.authorUsername}` : null;
  const authorInitial = authorName.trim().charAt(0).toUpperCase() || 'E';
  const relativeTime = formatRelativeTime(item.createdAt);
  const images = item.mediaUrls ?? [];
  const likesCount = item.likesCount ?? 0;
  const commentsCount = item.commentsCount ?? 0;
  const liked = Boolean(item.likedByCurrentUser);

  const handleLikePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onToggleLike?.(item);
  };

  const offlineVariant =
    offlineStatus === 'failed'
      ? 'danger'
      : offlineStatus === 'published'
        ? 'success'
        : 'warning';

  return (
    <Card
      testID={`feed-post-card-${item.id}`}
      style={{ padding: spacing.md, gap: spacing.sm }}
    >
      <View style={[styles.header, { gap: spacing.sm }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onPressAuthor?.(item.authorUsername || item.userId)}
          style={[styles.authorRow, { gap: spacing.sm }]}
        >
          <View style={[styles.avatarRing, { borderColor }]}>
            {item.authorAvatarUrl ? (
              <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatarImage} />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: colors.primaryLight },
                ]}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontFamily: typography.families.displayBold,
                    fontSize: typography.sizes.sm,
                  }}
                >
                  {authorInitial}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.authorMeta}>
            <View style={[styles.nameRow, { gap: spacing.xs }]}>
              <Text variant="label" numberOfLines={1} style={styles.authorName}>
                {authorName}
              </Text>
              {typeof item.authorLevel === 'number' ? (
                <Badge label={`Nv. ${item.authorLevel}`} variant="primary" />
              ) : null}
            </View>
            <View style={[styles.subRow, { gap: spacing.xs }]}>
              {authorHandle ? (
                <Text variant="caption" numberOfLines={1}>
                  {authorHandle}
                </Text>
              ) : null}
              {relativeTime ? (
                <Text variant="caption">
                  {authorHandle ? `· ${relativeTime}` : relativeTime}
                </Text>
              ) : null}
            </View>
          </View>
        </Pressable>

        {item.countsAsCheckin !== false ? (
          <Badge label="+10 pts" variant="success" />
        ) : null}
      </View>

      {item.communityId && item.communityName ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onPressCommunity?.(item.communityId!)}
          style={styles.communityRow}
        >
          <Badge label={item.communityName} variant="neutral" />
        </Pressable>
      ) : null}

      {offlineStatus ? (
        <View style={[styles.offlineRow, { gap: spacing.sm }]}>
          <Badge
            testID={`feed-post-offline-status-${item.id}`}
            label={OFFLINE_STATUS_LABELS[offlineStatus] ?? offlineStatus}
            variant={offlineVariant}
          />
          {offlineStatus === 'failed' && onRetryOffline ? (
            <Pressable
              testID={`feed-post-offline-retry-${item.id}`}
              accessibilityRole="button"
              onPress={onRetryOffline}
              style={[
                styles.retryButton,
                {
                  borderRadius: radii.pill,
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                },
              ]}
            >
              <RotateCcw size={12} color={colors.dangerText} />
              <Text variant="caption" color={colors.dangerText}>
                Tentar novamente
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {offlineStatus === 'failed' && offlineError ? (
        <Text variant="caption" color={colors.dangerText}>
          {offlineError}
        </Text>
      ) : null}

      {item.caption ? (
        <Pressable
          testID={`feed-post-open-${item.id}`}
          accessibilityRole="button"
          disabled={!onPressPost}
          onPress={() => onPressPost?.(item.id)}
        >
          <Text variant="body">{item.caption}</Text>
        </Pressable>
      ) : null}

      {images.length > 0 ? (
        <View
          style={[
            styles.imageGrid,
            { gap: spacing.xs },
          ]}
        >
          {images.map((url, idx) => (
            <Pressable
              key={`${item.id}-img-${idx}`}
              testID={`feed-post-image-${item.id}-${idx}`}
              accessibilityRole="imagebutton"
              onPress={() => onPressImage?.(images, idx)}
              style={[
                images.length === 1 ? styles.singleImageWrap : styles.multiImageWrap,
                { borderRadius: radii.md },
              ]}
            >
              <Image
                source={{ uri: url }}
                style={[styles.postImage, { borderRadius: radii.md }]}
                resizeMode="cover"
              />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View
        style={[
          styles.footer,
          {
            borderTopColor: colors.border,
            paddingTop: spacing.sm,
            gap: spacing.lg,
          },
        ]}
      >
        <Pressable
          testID={`feed-like-button-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel={liked ? 'Remover curtida' : 'Curtir'}
          accessibilityState={{ selected: liked }}
          onPress={handleLikePress}
          style={({ pressed }) => [
            styles.actionButton,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Heart
            size={18}
            color={liked ? colors.danger : colors.textMuted}
            fill={liked ? colors.danger : 'transparent'}
          />
          <Text
            variant="caption"
            color={liked ? colors.danger : colors.textMuted}
          >
            {likesCount}
          </Text>
        </Pressable>

        <Pressable
          testID={`feed-comment-button-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel="Comentários"
          onPress={() => onPressPost?.(item.id)}
          style={({ pressed }) => [
            styles.actionButton,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <MessageCircle size={18} color={colors.textMuted} />
          <Text variant="caption">{commentsCount}</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  authorRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorMeta: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorName: {
    flexShrink: 1,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  communityRow: {
    alignSelf: 'flex-start',
  },
  offlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  singleImageWrap: {
    width: '100%',
    height: 220,
    overflow: 'hidden',
  },
  multiImageWrap: {
    width: '48.5%',
    height: 150,
    overflow: 'hidden',
  },
  postImage: {
    width: '100%',
    height: '100%',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
  },
});

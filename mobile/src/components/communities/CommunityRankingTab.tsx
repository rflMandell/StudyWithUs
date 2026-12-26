import React from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { Flame, Medal, Trophy } from 'lucide-react-native';
import type { RankingEntry, UserRankingPosition } from '@studywithus/shared/types';
import { formatPoints } from '@studywithus/shared/utils';

import { Badge, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface CommunityRankingTabProps {
  entries: RankingEntry[];
  myPosition: UserRankingPosition | null;
  currentUserId?: string | null;
  loading: boolean;
}

function getInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) {
    return 'E';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function CommunityRankingTab({
  entries,
  myPosition,
  currentUserId,
  loading,
}: CommunityRankingTabProps) {
  const { colors, radii, spacing } = useTheme();

  if (loading) {
    return (
      <View style={[styles.centered, { paddingVertical: spacing['2xl'], gap: spacing.sm }]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text variant="bodyMuted">Carregando ranking...</Text>
      </View>
    );
  }

  const showPodium = entries.length >= 2;
  const podiumOrder: RankingEntry[] = showPodium
    ? entries.length >= 3
      ? [entries[1], entries[0], entries[2]]
      : [entries[0], entries[1]]
    : [];

  return (
    <View style={{ gap: spacing.md }} testID="community-ranking-tab">
      {myPosition && myPosition.position > 0 ? (
        <Card
          variant="premium"
          testID="my-ranking-position-card"
          style={{ gap: spacing.xs }}
        >
          <View style={[styles.myPosHeader, { gap: spacing.sm }]}>
            <Trophy size={18} color={colors.textInverse} />
            <Text variant="label" color={colors.textInverse}>
              Sua colocação atual
            </Text>
          </View>
          <View style={styles.myPosRow}>
            <Text variant="display" color={colors.textInverse}>
              #{myPosition.position}
            </Text>
            <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
              <Text variant="h3" color={colors.textInverse}>
                {formatPoints(myPosition.points)}
              </Text>
              <View style={[styles.streakPillInverse, { borderRadius: radii.pill }]}>
                <Flame size={12} color="#fbbf24" />
                <Text variant="caption" color={colors.textInverse}>
                  {myPosition.streakAtUpdate} dias
                </Text>
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      {showPodium ? (
        <Card variant="secondary" testID="ranking-podium" style={{ gap: spacing.md }}>
          <View style={[styles.podiumTitle, { gap: spacing.xs }]}>
            <Medal size={16} color={colors.primary} />
            <Text variant="label">Pódio</Text>
          </View>
          <View style={[styles.podiumRow, { gap: spacing.sm }]}>
            {podiumOrder.map((entry) => {
              const isFirst = entry.position === 1;
              const isSecond = entry.position === 2;
              const medalColor = isFirst
                ? '#f59e0b'
                : isSecond
                  ? '#94a3b8'
                  : '#c27b48';
              return (
                <View
                  key={entry.userId}
                  style={[
                    styles.podiumSlot,
                    {
                      backgroundColor: isFirst ? colors.primaryLight : colors.bgCard,
                      borderColor: isFirst ? colors.primary : colors.border,
                      borderRadius: radii.md,
                      paddingVertical: isFirst ? spacing.md : spacing.sm,
                      paddingHorizontal: spacing.xs,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <Text
                    variant="label"
                    color={medalColor}
                  >
                    {entry.position}º
                  </Text>
                  {entry.avatarUrl ? (
                    <Image
                      source={{ uri: entry.avatarUrl }}
                      style={[
                        styles.podiumAvatar,
                        isFirst ? styles.podiumAvatarFirst : null,
                        { borderColor: medalColor },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.podiumAvatar,
                        isFirst ? styles.podiumAvatarFirst : null,
                        styles.avatarFallback,
                        { backgroundColor: colors.bgSecondary, borderColor: medalColor },
                      ]}
                    >
                      <Text variant="label" color={colors.primary}>
                        {getInitials(entry.name || entry.username)}
                      </Text>
                    </View>
                  )}
                  <Text variant="caption" numberOfLines={1} style={styles.podiumName}>
                    {entry.name || entry.username}
                  </Text>
                  <Text variant="label" color={colors.primary} numberOfLines={1}>
                    {formatPoints(entry.points)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      {entries.length === 0 ? (
        <Card variant="secondary" style={[styles.centered, { gap: spacing.xs }]}>
          <Trophy size={24} color={colors.textMuted} />
          <Text variant="label">Nenhum participante no ranking ainda</Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            Faça check-ins nesta comunidade para conquistar pontos.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {entries.map((entry) => {
            const isCurrentUser = Boolean(currentUserId && entry.userId === currentUserId);
            return (
              <Card
                key={entry.userId}
                testID={`ranking-entry-${entry.userId}`}
                style={[
                  styles.entryCard,
                  {
                    borderColor: isCurrentUser ? colors.primary : colors.border,
                    backgroundColor: isCurrentUser
                      ? colors.primaryLight
                      : colors.bgCard,
                    padding: spacing.md,
                    gap: spacing.md,
                  },
                ]}
              >
                <Text
                  variant="h3"
                  color={entry.position <= 3 ? colors.primary : colors.textMuted}
                  style={styles.positionText}
                >
                  #{entry.position}
                </Text>

                {entry.avatarUrl ? (
                  <Image
                    source={{ uri: entry.avatarUrl }}
                    style={styles.entryAvatar}
                  />
                ) : (
                  <View
                    style={[
                      styles.entryAvatar,
                      styles.avatarFallback,
                      { backgroundColor: colors.bgSecondary },
                    ]}
                  >
                    <Text variant="label" color={colors.primary}>
                      {getInitials(entry.name || entry.username)}
                    </Text>
                  </View>
                )}

                <View style={styles.entryInfo}>
                  <View style={[styles.nameRow, { gap: spacing.xs }]}>
                    <Text variant="label" numberOfLines={1} style={styles.flexShrink}>
                      {entry.name || entry.username}
                    </Text>
                    {isCurrentUser ? <Badge label="Você" variant="primary" /> : null}
                  </View>
                  <Text variant="caption" numberOfLines={1}>
                    @{entry.username}
                  </Text>
                </View>

                <View style={[styles.entryStats, { gap: spacing.xs }]}>
                  <Text variant="label" color={colors.primary}>
                    {formatPoints(entry.points)}
                  </Text>
                  <View
                    style={[
                      styles.streakPill,
                      {
                        backgroundColor: colors.warningLight,
                        borderColor: colors.warningBorder,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Flame size={11} color={colors.warningText} />
                    <Text variant="caption" color={colors.warningText}>
                      {entry.streakAtUpdate}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  myPosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  myPosRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  streakPillInverse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  podiumTitle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  podiumSlot: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  podiumAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
  },
  podiumAvatarFirst: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  podiumName: {
    textAlign: 'center',
    width: '100%',
  },
  entryCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  positionText: {
    width: 34,
  },
  entryAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexShrink: {
    flexShrink: 1,
  },
  entryStats: {
    alignItems: 'flex-end',
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
  },
});

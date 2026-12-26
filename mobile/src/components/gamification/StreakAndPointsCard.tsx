import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Calendar, Coins, Flame, History, RotateCcw, Trophy } from 'lucide-react-native';
import type {
  PointTransaction,
  PointTransactionType,
  UserPointsSummary,
  UserStreak,
} from '@studywithus/shared/types';
import {
  formatPoints,
  formatRelativeTime,
  formatStreak,
} from '@studywithus/shared/utils';

import { Badge, Button, Card, Text } from '@/components/ui';
import { getPointTransactionLabel } from '@/services/gamificationService';
import { useTheme } from '@/theme';

export interface StreakAndPointsCardProps {
  streak: UserStreak | null;
  pointsSummary: UserPointsSummary | null;
  transactions: PointTransaction[];
  hasNext: boolean;
  loadingMore?: boolean;
  onLoadMore: () => void;
}

function formatActivityDate(isoDate?: string | null): string {
  if (!isoDate) {
    return 'Sem atividade recente';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function getTransactionBadgeVariant(
  type: PointTransactionType
): 'primary' | 'success' | 'warning' | 'danger' | 'neutral' {
  switch (type) {
    case 'CHECKIN':
      return 'primary';
    case 'CHALLENGE':
      return 'success';
    case 'BONUS':
      return 'warning';
    case 'REVERSAL':
      return 'danger';
    case 'ADMIN_ADJUSTMENT':
      return 'neutral';
  }
}

export function StreakAndPointsCard({
  streak,
  pointsSummary,
  transactions,
  hasNext,
  loadingMore = false,
  onLoadMore,
}: StreakAndPointsCardProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const currentStreak = streak?.currentStreak ?? 0;
  const longestStreak = streak?.longestStreak ?? 0;
  const currentPoints = pointsSummary?.currentPoints ?? 0;
  const lifetimePoints = pointsSummary?.lifetimePoints ?? 0;

  const milestoneProgress = Math.max(0, currentPoints) % 100;
  const pointsToNextMilestone = 100 - milestoneProgress;

  return (
    <View style={{ gap: spacing.lg }}>
      {/* Streak Summary Card */}
      <Card variant="elevated" testID="streak-summary-card">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Flame size={18} color={colors.primary} />
          <Text variant="h3">Sequência de Estudos</Text>
        </View>

        <View style={[styles.statsRow, { gap: spacing.sm }]}>
          <View
            style={[
              styles.statTile,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Flame size={16} color={colors.primary} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Sequência atual
            </Text>
            <Text variant="h2" color={colors.primary} testID="current-streak-value">
              {formatStreak(currentStreak)}
            </Text>
          </View>

          <View
            style={[
              styles.statTile,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Trophy size={16} color={colors.textMuted} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Recorde pessoal
            </Text>
            <Text variant="h2" color={colors.textMain} testID="longest-streak-value">
              {formatStreak(longestStreak)}
            </Text>
          </View>
        </View>

        <View style={[styles.metaLine, { marginTop: spacing.md }]}>
          <Calendar size={14} color={colors.textMuted} />
          <Text variant="caption" testID="last-activity-date">
            {`Última atividade: ${formatActivityDate(streak?.lastActivityDate)}`}
          </Text>
        </View>
      </Card>

      {/* Points Summary Card */}
      <Card variant="default" testID="points-summary-card">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Coins size={18} color={colors.primary} />
          <Text variant="h3">Pontos</Text>
        </View>

        <View style={[styles.statsRow, { gap: spacing.sm }]}>
          <View
            style={[
              styles.statTile,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption">Saldo atual</Text>
            <Text variant="h2" color={colors.primary} testID="current-points-value">
              {formatPoints(currentPoints)}
            </Text>
          </View>

          <View
            style={[
              styles.statTile,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption">Total acumulado</Text>
            <Text variant="h2" color={colors.textMain} testID="lifetime-points-value">
              {formatPoints(lifetimePoints)}
            </Text>
          </View>
        </View>

        {/* Next 100-pt milestone bar */}
        <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
          <View style={styles.milestoneHeader}>
            <Text variant="caption">Próximo marco de 100 pts</Text>
            <Text
              variant="caption"
              color={colors.primary}
              style={{ fontFamily: typography.families.sansSemiBold }}
              testID="points-milestone-label"
            >
              {`${milestoneProgress}/100 pts`}
            </Text>
          </View>

          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: milestoneProgress }}
            testID="points-milestone-bar"
            style={[
              styles.progressTrack,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${milestoneProgress}%`,
                  backgroundColor: colors.primarySolid,
                  borderRadius: radii.pill,
                },
              ]}
            />
          </View>

          <Text variant="caption">
            {`Faltam ${pointsToNextMilestone} pts para o próximo marco.`}
          </Text>
        </View>
      </Card>

      {/* Points Transaction History */}
      <Card variant="default" testID="points-history-card">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <History size={18} color={colors.primary} />
          <Text variant="h3">Histórico de Pontos</Text>
        </View>

        {transactions.length === 0 ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <Text variant="bodyMuted">Nenhuma movimentação de pontos ainda.</Text>
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {transactions.map((tx) => {
              const isPositive = tx.amount >= 0;
              const signedAmount = `${isPositive ? '+' : ''}${tx.amount} pts`;
              const isReversed = Boolean(tx.reversedAt);

              return (
                <View
                  key={tx.id}
                  testID={`point-tx-${tx.id}`}
                  style={[
                    styles.txRow,
                    {
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      opacity: isReversed ? 0.65 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <View style={styles.txBadges}>
                      <Badge
                        label={getPointTransactionLabel(tx.type)}
                        variant={getTransactionBadgeVariant(tx.type)}
                      />
                      {isReversed ? (
                        <Badge
                          label="Estornado"
                          variant="danger"
                          icon={<RotateCcw size={11} color={colors.dangerText} />}
                        />
                      ) : null}
                    </View>
                    <Text variant="caption">{formatRelativeTime(tx.createdAt)}</Text>
                  </View>

                  <Text
                    variant="tabular"
                    color={
                      isReversed
                        ? colors.textMuted
                        : isPositive
                          ? colors.success
                          : colors.danger
                    }
                    style={[
                      { fontSize: typography.sizes.sm },
                      isReversed ? styles.strikethrough : null,
                    ]}
                  >
                    {signedAmount}
                  </Text>
                </View>
              );
            })}

            {hasNext ? (
              <View style={{ marginTop: spacing.sm }}>
                <Button
                  title="Carregar mais"
                  variant="secondary"
                  fullWidth
                  loading={loadingMore}
                  onPress={onLoadMore}
                  testID="load-more-points-button"
                />
              </View>
            ) : null}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statTile: {
    flex: 1,
    borderWidth: 1,
    gap: 2,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTrack: {
    height: 10,
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 10,
  },
  txBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
});

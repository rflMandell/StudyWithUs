import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Crown,
  History,
  Layers,
  Minus,
  Shield,
  Trophy,
} from 'lucide-react-native';
import type {
  LeagueDivisionInfo,
  LeagueHistoryEntry,
  LeagueLeaderboardEntry,
  LeagueView,
  LeagueZone,
} from '@studywithus/shared/types';
import { formatPoints } from '@studywithus/shared/utils';

import { Badge, Card, Text } from '@/components/ui';
import {
  DIVISION_META,
  getLeagueOutcomeMeta,
  getLeagueZoneMeta,
} from '@/services/gamificationService';
import { useTheme } from '@/theme';

export interface LeagueLeaderboardCardProps {
  league: LeagueView;
  history: LeagueHistoryEntry[];
  divisions: LeagueDivisionInfo[];
  currentUserId?: string;
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) {
    return 'SU';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function resolveZone(
  entry: LeagueLeaderboardEntry,
  poolSize: number,
  promoteCount: number,
  relegateCount: number
): LeagueZone {
  if (entry.zone) {
    return entry.zone;
  }
  if (promoteCount > 0 && entry.rank <= promoteCount) {
    return 'PROMOTION';
  }
  if (relegateCount > 0 && entry.rank > Math.max(0, poolSize - relegateCount)) {
    return 'RELEGATION';
  }
  return 'SAFE';
}

function getZoneBadgeVariant(zone: LeagueZone): 'success' | 'danger' | 'neutral' {
  if (zone === 'PROMOTION') {
    return 'success';
  }
  if (zone === 'RELEGATION') {
    return 'danger';
  }
  return 'neutral';
}

function ZoneIcon({ zone, color }: { zone: LeagueZone; color: string }) {
  if (zone === 'PROMOTION') {
    return <ArrowUpRight size={14} color={color} />;
  }
  if (zone === 'RELEGATION') {
    return <ArrowDownRight size={14} color={color} />;
  }
  return <Minus size={14} color={color} />;
}

export function LeagueLeaderboardCard({
  league,
  history,
  divisions,
  currentUserId,
}: LeagueLeaderboardCardProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [showHistory, setShowHistory] = useState(false);
  const [showDivisions, setShowDivisions] = useState(false);

  const currentDivisionMeta = DIVISION_META[league.currentDivision];
  const highestDivisionMeta = DIVISION_META[league.highestDivision];
  const myZoneMeta = getLeagueZoneMeta(league.myZone);

  const sortedLeaderboard = [...league.leaderboard].sort((a, b) => a.rank - b.rank);
  const sortedDivisions = [...divisions].sort((a, b) => a.tier - b.tier);

  return (
    <View style={{ gap: spacing.lg }}>
      {/* League Summary Hero Card */}
      <Card variant="elevated" testID="league-summary-card">
        <View style={[styles.summaryHeader, { gap: spacing.sm }]}>
          <View style={styles.divisionRow}>
            <View
              style={[
                styles.divisionChip,
                {
                  backgroundColor: currentDivisionMeta.bgColor,
                  borderColor: currentDivisionMeta.color,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                },
              ]}
              testID="league-current-division"
            >
              <Trophy size={15} color={currentDivisionMeta.color} />
              <Text
                style={{
                  color: currentDivisionMeta.color,
                  fontFamily: typography.families.displayBold,
                  fontSize: typography.sizes.sm,
                }}
              >
                {`Liga ${currentDivisionMeta.label}`}
              </Text>
            </View>

            <View
              style={[
                styles.highestChip,
                {
                  backgroundColor: colors.bgSecondary,
                  borderColor: colors.border,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.sm + 2,
                  paddingVertical: spacing.xs,
                },
              ]}
              testID="league-highest-division"
            >
              <Crown size={12} color={highestDivisionMeta.color} />
              <Text variant="caption" color={colors.textMuted}>
                {`Recorde: ${highestDivisionMeta.label}`}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text variant="caption" color={colors.textMuted} testID="league-week-key">
              {`Semana ${league.weekKey}`}
            </Text>
            <Text variant="caption" color={colors.textMuted} testID="league-pool-info">
              {`Pool #${league.poolNumber} (${league.poolSize}/30)`}
            </Text>
          </View>
        </View>

        {/* My Standing Highlight */}
        <View
          style={[
            styles.myStandingBox,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              padding: spacing.md,
              marginTop: spacing.md,
            },
          ]}
          testID="league-my-standing"
        >
          <View style={styles.myStandingLeft}>
            <Text variant="caption" color={colors.textMuted}>
              Sua posição
            </Text>
            <View style={styles.myStandingNumbers}>
              <Text variant="h2" color={colors.primary}>
                {`#${league.myRank}`}
              </Text>
              <Text variant="label" color={colors.textMain}>
                {formatPoints(league.myWeeklyScore)}
              </Text>
            </View>
          </View>
          <Badge
            label={myZoneMeta.label}
            variant={getZoneBadgeVariant(league.myZone)}
            icon={<ZoneIcon zone={league.myZone} color={myZoneMeta.color} />}
            testID="league-my-zone-badge"
          />
        </View>

        {/* Zone Legend */}
        <View style={[styles.legendRow, { marginTop: spacing.md, gap: spacing.sm }]}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#059669' }]} />
            <Text variant="caption">{`Top ${league.promoteCount} sobem`}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#64748b' }]} />
            <Text variant="caption">Zona segura</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#dc2626' }]} />
            <Text variant="caption">{`Últimos ${league.relegateCount} descem`}</Text>
          </View>
        </View>
      </Card>

      {/* Pool Leaderboard */}
      <Card variant="default" testID="league-leaderboard-list">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Shield size={18} color={colors.primary} />
          <Text variant="h3">Classificação do Pool</Text>
        </View>

        {sortedLeaderboard.length === 0 ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <Text variant="bodyMuted">
              Nenhum participante registrado neste pool ainda.
            </Text>
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {sortedLeaderboard.map((entry, index) => {
              const zone = resolveZone(
                entry,
                league.poolSize,
                league.promoteCount,
                league.relegateCount
              );
              const zoneMeta = getLeagueZoneMeta(zone);
              const prevEntry = index > 0 ? sortedLeaderboard[index - 1] : null;
              const prevZone = prevEntry
                ? resolveZone(
                    prevEntry,
                    league.poolSize,
                    league.promoteCount,
                    league.relegateCount
                  )
                : null;
              const showZoneDivider = prevZone !== zone;
              const isCurrentUser = Boolean(currentUserId && entry.userId === currentUserId);

              return (
                <View key={entry.userId} style={{ gap: spacing.xs }}>
                  {showZoneDivider ? (
                    <View
                      style={[
                        styles.zoneDivider,
                        {
                          backgroundColor: zoneMeta.bgColor,
                          borderRadius: radii.sm,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: spacing.xs,
                          marginTop: index > 0 ? spacing.xs : 0,
                        },
                      ]}
                      testID={`league-zone-header-${zone}`}
                    >
                      <ZoneIcon zone={zone} color={zoneMeta.color} />
                      <Text
                        style={{
                          color: zoneMeta.color,
                          fontFamily: typography.families.sansSemiBold,
                          fontSize: typography.sizes.xs,
                        }}
                      >
                        {zoneMeta.label}
                      </Text>
                    </View>
                  ) : null}

                  <View
                    testID={`league-row-${entry.userId}`}
                    accessibilityLabel={`${entry.rank}º ${entry.name}, ${entry.weeklyScore} pontos, ${zoneMeta.label}${isCurrentUser ? ', você' : ''}`}
                    style={[
                      styles.leaderboardRow,
                      {
                        backgroundColor: isCurrentUser
                          ? colors.primaryLight
                          : colors.bgSecondary,
                        borderColor: isCurrentUser ? colors.primary : colors.border,
                        borderLeftColor: zoneMeta.color,
                        borderRadius: radii.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                      },
                    ]}
                  >
                    <View style={styles.rankBox}>
                      <Text
                        variant="tabular"
                        color={isCurrentUser ? colors.primary : colors.textMain}
                        style={{ fontSize: typography.sizes.sm }}
                      >
                        {`#${entry.rank}`}
                      </Text>
                    </View>

                    {entry.avatarUrl ? (
                      <Image
                        source={{ uri: entry.avatarUrl }}
                        style={[
                          styles.avatarImage,
                          { borderColor: isCurrentUser ? colors.primary : colors.borderStrong },
                        ]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.avatarFallback,
                          {
                            backgroundColor: isCurrentUser
                              ? colors.primary
                              : colors.lavenderSoft,
                            borderColor: isCurrentUser ? colors.primary : colors.borderStrong,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: isCurrentUser ? colors.textInverse : colors.primary,
                            fontFamily: typography.families.sansBold,
                            fontSize: typography.sizes.xs,
                          }}
                        >
                          {getInitials(entry.name)}
                        </Text>
                      </View>
                    )}

                    <View style={styles.userInfo}>
                      <View style={styles.userNameLine}>
                        <Text
                          variant="label"
                          color={colors.textMain}
                          numberOfLines={1}
                          style={styles.userNameText}
                        >
                          {entry.name}
                        </Text>
                        {isCurrentUser ? (
                          <Badge label="Você" variant="primary" />
                        ) : null}
                      </View>
                      <Text variant="caption" numberOfLines={1}>
                        {`@${entry.username}`}
                      </Text>
                    </View>

                    <View style={styles.scoreBox}>
                      <Text
                        variant="tabular"
                        color={isCurrentUser ? colors.primary : colors.textMain}
                        style={{ fontSize: typography.sizes.sm }}
                      >
                        {formatPoints(entry.weeklyScore)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {/* Collapsible Season History */}
      <Card variant="default">
        <Pressable
          onPress={() => setShowHistory((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showHistory }}
          testID="league-history-toggle"
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeader}>
            <History size={18} color={colors.primary} />
            <Text variant="h3">Histórico de Temporadas</Text>
          </View>
          {showHistory ? (
            <ChevronUp size={18} color={colors.textMuted} />
          ) : (
            <ChevronDown size={18} color={colors.textMuted} />
          )}
        </Pressable>

        {showHistory ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }} testID="league-history-list">
            {history.length === 0 ? (
              <Text variant="bodyMuted">
                Você ainda não possui temporadas anteriores registradas.
              </Text>
            ) : (
              history.map((item) => {
                const outcomeMeta = getLeagueOutcomeMeta(item.outcome);
                const divMeta = DIVISION_META[item.division];
                const nextDivMeta = DIVISION_META[item.nextDivision];

                return (
                  <View
                    key={item.id}
                    testID={`league-history-item-${item.id}`}
                    style={[
                      styles.historyRow,
                      {
                        backgroundColor: colors.bgSecondary,
                        borderColor: colors.border,
                        borderRadius: radii.md,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="label">{`Semana ${item.weekKey}`}</Text>
                      <Text variant="caption">
                        {`${divMeta.label} → ${nextDivMeta.label} • #${item.finalRank} (${formatPoints(item.weeklyScore)})`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.outcomePill,
                        {
                          borderColor: outcomeMeta.color,
                          borderRadius: radii.pill,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: spacing.xs - 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: outcomeMeta.color,
                          fontFamily: typography.families.sansSemiBold,
                          fontSize: typography.sizes.xs,
                        }}
                      >
                        {outcomeMeta.label}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : null}
      </Card>

      {/* Collapsible Divisions List */}
      <Card variant="default">
        <Pressable
          onPress={() => setShowDivisions((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDivisions }}
          testID="league-divisions-toggle"
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeader}>
            <Layers size={18} color={colors.primary} />
            <Text variant="h3">Divisões da Liga</Text>
          </View>
          {showDivisions ? (
            <ChevronUp size={18} color={colors.textMuted} />
          ) : (
            <ChevronDown size={18} color={colors.textMuted} />
          )}
        </Pressable>

        {showDivisions ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }} testID="league-divisions-list">
            {sortedDivisions.length === 0 ? (
              <Text variant="bodyMuted">Informações das divisões indisponíveis.</Text>
            ) : (
              sortedDivisions.map((division) => {
                const meta = DIVISION_META[division.division];
                const isCurrent = division.division === league.currentDivision;

                return (
                  <View
                    key={division.division}
                    testID={`league-division-item-${division.division}`}
                    style={[
                      styles.divisionListRow,
                      {
                        backgroundColor: isCurrent ? meta.bgColor : colors.bgSecondary,
                        borderColor: isCurrent ? meta.color : colors.border,
                        borderRadius: radii.md,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <View style={[styles.divisionDot, { backgroundColor: meta.color }]} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.divisionNameRow}>
                        <Text variant="label" color={colors.textMain}>
                          {division.displayName || meta.label}
                        </Text>
                        {isCurrent ? <Badge label="Atual" variant="primary" /> : null}
                      </View>
                      <Text variant="caption">
                        {`Pool de ${division.maxPoolSize} • Top ${division.promoteTopN} sobem • Últimos ${division.relegateBottomN} descem`}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryHeader: {
    flexDirection: 'column',
  },
  divisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  divisionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 6,
  },
  highestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  myStandingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 12,
  },
  myStandingLeft: {
    gap: 2,
  },
  myStandingNumbers: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zoneDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  leaderboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderLeftWidth: 4,
    gap: 10,
  },
  rankBox: {
    width: 34,
    alignItems: 'flex-start',
  },
  avatarImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
  },
  avatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  userNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userNameText: {
    flexShrink: 1,
  },
  scoreBox: {
    alignItems: 'flex-end',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 10,
  },
  outcomePill: {
    borderWidth: 1,
  },
  divisionListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 10,
  },
  divisionDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  divisionNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

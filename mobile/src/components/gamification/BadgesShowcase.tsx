import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Award, Lock } from 'lucide-react-native';
import type { BadgeCatalogItem, UserBadge } from '@studywithus/shared/types';

import { Badge, Card, Text } from '@/components/ui';
import { mergeBadgesCatalog } from '@/services/gamificationService';
import { useTheme } from '@/theme';

export type BadgeFilter = 'ALL' | 'UNLOCKED' | 'LOCKED';

export interface BadgesShowcaseProps {
  catalog: BadgeCatalogItem[];
  earned: UserBadge[];
}

function formatPtBrDate(isoDate?: string): string {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function BadgesShowcase({ catalog, earned }: BadgesShowcaseProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [filter, setFilter] = useState<BadgeFilter>('ALL');

  const merged = useMemo(() => mergeBadgesCatalog(catalog, earned), [catalog, earned]);
  const unlockedCount = useMemo(
    () => merged.filter((item) => item.unlocked).length,
    [merged]
  );
  const lockedCount = merged.length - unlockedCount;

  const filteredBadges = useMemo(() => {
    if (filter === 'UNLOCKED') {
      return merged.filter((item) => item.unlocked);
    }
    if (filter === 'LOCKED') {
      return merged.filter((item) => !item.unlocked);
    }
    return merged;
  }, [filter, merged]);

  const filters: Array<{ id: BadgeFilter; label: string; count: number }> = [
    { id: 'ALL', label: 'Todas', count: merged.length },
    { id: 'UNLOCKED', label: 'Conquistadas', count: unlockedCount },
    { id: 'LOCKED', label: 'Bloqueadas', count: lockedCount },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      {/* Filter Chips */}
      <View style={[styles.filterRow, { gap: spacing.sm }]}>
        {filters.map((chip) => {
          const isActive = filter === chip.id;
          return (
            <Pressable
              key={chip.id}
              onPress={() => setFilter(chip.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              testID={`badges-filter-${chip.id}`}
              style={[
                styles.filterChip,
                {
                  backgroundColor: isActive ? colors.primarySolid : colors.bgSecondary,
                  borderColor: isActive ? colors.primarySolid : colors.border,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 2,
                },
              ]}
            >
              <Text
                style={{
                  color: isActive ? colors.textInverse : colors.textMain,
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: typography.sizes.xs,
                }}
              >
                {`${chip.label} (${chip.count})`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Badges List / Grid */}
      {filteredBadges.length === 0 ? (
        <Card variant="default" testID="badges-empty-state">
          <View style={styles.emptyBox}>
            <Award size={28} color={colors.textMuted} />
            <Text variant="label" style={{ textAlign: 'center' }}>
              {filter === 'UNLOCKED'
                ? 'Nenhuma badge conquistada ainda.'
                : filter === 'LOCKED'
                  ? 'Parabéns! Você conquistou todas as badges.'
                  : 'Nenhuma badge disponível no catálogo.'}
            </Text>
            <Text variant="caption" style={{ textAlign: 'center' }}>
              Continue fazendo check-ins e completando desafios para desbloquear novas conquistas.
            </Text>
          </View>
        </Card>
      ) : (
        <View style={[styles.grid, { gap: spacing.sm }]} testID="badges-grid">
          {filteredBadges.map((badge) => {
            const formattedDate = badge.unlocked ? formatPtBrDate(badge.awardedAt) : '';

            return (
              <Card
                key={badge.id}
                variant="default"
                testID={`badge-card-${badge.id}`}
                style={[
                  styles.badgeCard,
                  {
                    opacity: badge.unlocked ? 1 : 0.6,
                    backgroundColor: badge.unlocked
                      ? colors.bgCard
                      : colors.bgSecondary,
                    borderColor: badge.unlocked ? colors.borderStrong : colors.border,
                  },
                ]}
              >
                <View style={styles.badgeTopRow}>
                  <View
                    style={[
                      styles.iconContainer,
                      {
                        backgroundColor: badge.unlocked
                          ? colors.primaryLight
                          : colors.bgMain,
                        borderColor: badge.unlocked
                          ? colors.primary
                          : colors.borderStrong,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    {badge.imageUrl ? (
                      <Image
                        source={{ uri: badge.imageUrl }}
                        style={styles.badgeImage}
                      />
                    ) : badge.unlocked ? (
                      <Award size={22} color={colors.primary} />
                    ) : (
                      <Lock size={20} color={colors.textMuted} />
                    )}
                  </View>

                  {!badge.unlocked ? (
                    <Lock size={14} color={colors.textMuted} />
                  ) : null}
                </View>

                <Text
                  variant="label"
                  color={colors.textMain}
                  numberOfLines={2}
                  style={{ marginTop: spacing.sm }}
                >
                  {badge.name}
                </Text>

                <Text
                  variant="caption"
                  numberOfLines={3}
                  style={{ marginTop: spacing.xs, flex: 1 }}
                >
                  {badge.description}
                </Text>

                <View style={{ marginTop: spacing.sm }}>
                  {badge.unlocked ? (
                    <Badge
                      label={formattedDate ? `Conquistada em ${formattedDate}` : 'Conquistada'}
                      variant="success"
                    />
                  ) : (
                    <Badge
                      label="Bloqueada"
                      variant="neutral"
                      icon={<Lock size={11} color={colors.textMuted} />}
                    />
                  )}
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
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  filterChip: {
    borderWidth: 1,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  badgeCard: {
    width: '48%',
    minHeight: 170,
  },
  badgeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badgeImage: {
    width: 36,
    height: 36,
    resizeMode: 'contain',
  },
});

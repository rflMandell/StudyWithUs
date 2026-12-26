import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Check, Crown, Lock, Palette, Sparkles, Tag } from 'lucide-react-native';
import type { EquipCosmeticData, UserLevel } from '@studywithus/shared/types';
import { formatXp, getAvatarBorderColor } from '@studywithus/shared/utils';

import { Badge, Card, Text } from '@/components/ui';
import { mergeCosmeticsCatalog } from '@/services/gamificationService';
import { useTheme } from '@/theme';

export interface LevelCosmeticsCardProps {
  userLevel: UserLevel;
  userName?: string;
  avatarUrl?: string | null;
  isEquipping?: boolean;
  isPremium?: boolean;
  onOpenPaywall?: () => void;
  onEquip: (data: EquipCosmeticData) => void | Promise<void>;
}

function getInitials(name?: string): string {
  const cleaned = name?.trim();
  if (!cleaned) {
    return 'SU';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function LevelCosmeticsCard({
  userLevel,
  userName,
  avatarUrl,
  isEquipping = false,
  isPremium = false,
  onOpenPaywall,
  onEquip,
}: LevelCosmeticsCardProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const { titles, borders } = useMemo(
    () => mergeCosmeticsCatalog(userLevel.level, userLevel.unlockedCosmetics, isPremium),
    [userLevel.level, userLevel.unlockedCosmetics, isPremium]
  );

  const selectedBorderCode = userLevel.activeAvatarBorder ?? 'BORDER_NONE';
  const selectedTitleCode = userLevel.activeTitle ?? 'TITLE_CALOURO';
  const borderColor = getAvatarBorderColor(selectedBorderCode);
  const hasVisibleBorder = Boolean(
    selectedBorderCode && selectedBorderCode !== 'BORDER_NONE'
  );

  const activeTitleLabel =
    titles.find((item) => item.code === selectedTitleCode)?.displayName ??
    userLevel.activeTitle ??
    'Calouro';

  const clampedProgress = Math.max(0, Math.min(100, Math.round(userLevel.progressPercent)));

  return (
    <View style={{ gap: spacing.lg }}>
      {/* Level & Live Avatar Preview Card */}
      <Card variant="elevated" testID="level-summary-card">
        <View style={[styles.previewRow, { gap: spacing.lg }]}>
          <View
            testID="avatar-border-preview"
            accessibilityLabel={`Preview do avatar com borda ${selectedBorderCode}`}
            style={[
              styles.avatarOuterRing,
              {
                borderColor: hasVisibleBorder ? borderColor : colors.borderStrong,
                borderWidth: hasVisibleBorder ? 4 : 2,
              },
            ]}
          >
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: colors.primaryLight },
                ]}
              >
                <Text variant="h2" color={colors.primary}>
                  {getInitials(userName)}
                </Text>
              </View>
            )}
          </View>

          <View style={{ flex: 1, gap: spacing.xs }}>
            <View style={styles.levelBadgeRow}>
              <Badge
                label={`Nível ${userLevel.level}`}
                variant="primary"
                icon={<Sparkles size={12} color={colors.primary} />}
                testID="current-level-badge"
              />
              <Text variant="caption" testID="total-xp-text">
                {formatXp(userLevel.totalXp)}
              </Text>
            </View>

            <Text variant="h3" numberOfLines={1}>
              {userName ?? 'Estudante'}
            </Text>

            <Badge
              label={activeTitleLabel}
              variant="neutral"
              icon={<Tag size={12} color={colors.textMuted} />}
              testID="active-title-badge"
            />
          </View>
        </View>

        {/* XP Progress Bar */}
        <View style={{ marginTop: spacing.lg, gap: spacing.xs }}>
          <View style={styles.xpLabelRow}>
            <Text variant="label" color={colors.textMain} testID="xp-progress-values">
              {`${formatXp(userLevel.currentLevelXp)} / ${formatXp(userLevel.nextLevelXp)}`}
            </Text>
            <Text
              variant="tabular"
              color={colors.primary}
              style={{ fontSize: typography.sizes.sm }}
              testID="xp-progress-percent"
            >
              {`${clampedProgress}%`}
            </Text>
          </View>

          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: clampedProgress }}
            testID="xp-progress-bar"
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
                  width: `${clampedProgress}%`,
                  backgroundColor: colors.primarySolid,
                  borderRadius: radii.pill,
                },
              ]}
            />
          </View>

          <Text variant="caption">
            {`Faltam ${formatXp(Math.max(0, userLevel.nextLevelXp - userLevel.currentLevelXp))} para o nível ${userLevel.level + 1}`}
          </Text>
        </View>
      </Card>

      {/* Titles Picker */}
      <Card variant="default" testID="cosmetics-titles-card">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Tag size={18} color={colors.primary} />
          <Text variant="h3">Títulos</Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          {titles.map((item) => {
            const isActive = item.code === selectedTitleCode;
            const isProLocked = Boolean(item.premiumOnly) && !isPremium;
            const disabled = isEquipping || (!item.unlocked && !isProLocked);

            return (
              <Pressable
                key={item.code}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !item.unlocked && !isProLocked,
                  selected: isActive,
                }}
                testID={`cosmetic-title-${item.code}`}
                onPress={() => {
                  if (isProLocked) {
                    onOpenPaywall?.();
                    return;
                  }
                  if (!item.unlocked || isActive) {
                    return;
                  }
                  void onEquip({ title: item.code });
                }}
                style={({ pressed }) => [
                  styles.cosmeticRow,
                  {
                    backgroundColor: isActive
                      ? colors.primaryLight
                      : colors.bgSecondary,
                    borderColor: isActive
                      ? colors.primary
                      : item.premiumOnly
                        ? colors.borderStrong
                        : colors.border,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    opacity: isProLocked
                      ? pressed
                        ? 0.85
                        : 0.9
                      : !item.unlocked
                        ? 0.55
                        : pressed
                          ? 0.85
                          : 1,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.itemTitleRow}>
                    <Text
                      variant="label"
                      color={isActive ? colors.primary : colors.textMain}
                    >
                      {item.displayName}
                    </Text>
                    {item.premiumOnly && !isProLocked ? (
                      <Badge
                        label="Pro"
                        variant="primary"
                        icon={<Crown size={10} color={colors.primary} />}
                      />
                    ) : null}
                  </View>
                  <Text variant="caption">
                    {isProLocked
                      ? 'Exclusivo StudyWithUs Pro — toque para desbloquear'
                      : item.unlocked
                        ? isActive
                          ? 'Equipado no seu perfil'
                          : 'Toque para equipar'
                        : `Desbloqueia no Nível ${item.unlockedAtLevel}`}
                  </Text>
                </View>

                {isProLocked ? (
                  <Badge
                    label="Pro"
                    variant="primary"
                    icon={<Crown size={12} color={colors.primary} />}
                  />
                ) : !item.unlocked ? (
                  <Badge
                    label={`Nível ${item.unlockedAtLevel}`}
                    variant="neutral"
                    icon={<Lock size={12} color={colors.textMuted} />}
                  />
                ) : isActive ? (
                  <Badge
                    label="Ativo"
                    variant="primary"
                    icon={<Check size={12} color={colors.primary} />}
                  />
                ) : (
                  <Badge label="Equipar" variant="neutral" />
                )}
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Avatar Borders Picker */}
      <Card variant="default" testID="cosmetics-borders-card">
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Palette size={18} color={colors.primary} />
          <Text variant="h3">Bordas de Avatar</Text>
        </View>

        <View style={[styles.bordersGrid, { gap: spacing.sm }]}>
          {borders.map((item) => {
            const isActive = item.code === selectedBorderCode;
            const isProLocked = Boolean(item.premiumOnly) && !isPremium;
            const disabled = isEquipping || (!item.unlocked && !isProLocked);
            const swatchColor =
              item.code === 'BORDER_NONE'
                ? colors.borderStrong
                : getAvatarBorderColor(item.code);

            return (
              <Pressable
                key={item.code}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !item.unlocked && !isProLocked,
                  selected: isActive,
                }}
                testID={`cosmetic-border-${item.code}`}
                onPress={() => {
                  if (isProLocked) {
                    onOpenPaywall?.();
                    return;
                  }
                  if (!item.unlocked || isActive) {
                    return;
                  }
                  void onEquip({ avatarBorder: item.code });
                }}
                style={({ pressed }) => [
                  styles.borderTile,
                  {
                    backgroundColor: isActive
                      ? colors.primaryLight
                      : colors.bgSecondary,
                    borderColor: isActive
                      ? colors.primary
                      : item.premiumOnly
                        ? colors.borderStrong
                        : colors.border,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    opacity: isProLocked
                      ? pressed
                        ? 0.85
                        : 0.9
                      : !item.unlocked
                        ? 0.55
                        : pressed
                          ? 0.85
                          : 1,
                  },
                ]}
              >
                <View style={styles.borderSwatchRow}>
                  <View
                    style={[
                      styles.borderSwatch,
                      {
                        borderColor: swatchColor,
                        borderWidth: item.code === 'BORDER_NONE' ? 1.5 : 3.5,
                        borderStyle: item.code === 'BORDER_NONE' ? 'dashed' : 'solid',
                      },
                    ]}
                  />
                  {isProLocked ? (
                    <Crown size={14} color={colors.primary} />
                  ) : !item.unlocked ? (
                    <Lock size={14} color={colors.textMuted} />
                  ) : isActive ? (
                    <Check size={14} color={colors.primary} />
                  ) : null}
                </View>

                <Text
                  variant="label"
                  numberOfLines={1}
                  color={isActive ? colors.primary : colors.textMain}
                  style={{ marginTop: spacing.xs }}
                >
                  {item.displayName}
                </Text>

                {item.premiumOnly ? (
                  <View style={{ marginTop: spacing.xs }}>
                    <Badge
                      label="Pro"
                      variant="primary"
                      icon={<Crown size={10} color={colors.primary} />}
                    />
                  </View>
                ) : !item.unlocked ? (
                  <View style={{ marginTop: spacing.xs }}>
                    <Badge label={`Nível ${item.unlockedAtLevel}`} variant="neutral" />
                  </View>
                ) : (
                  <Text variant="caption" style={{ marginTop: 2 }}>
                    {isActive ? 'Equipada' : 'Disponível'}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarOuterRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  xpLabelRow: {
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cosmeticRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 10,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  bordersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  borderTile: {
    width: '48%',
    borderWidth: 1,
  },
  borderSwatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  borderSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
});

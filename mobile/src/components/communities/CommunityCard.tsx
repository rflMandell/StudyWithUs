import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import {
  CheckCircle2,
  Clock,
  Crown,
  Globe,
  Lock,
  Shield,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react-native';
import type { Community, CommunityRole } from '@studywithus/shared/types';

import { Badge, Button, Card, Text, type BadgeVariant } from '@/components/ui';
import { useTheme } from '@/theme';

export const RANKING_TYPE_LABELS: Record<string, string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  ALL_TIME: 'Geral',
};

export const ROLE_LABELS: Record<CommunityRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MODERATOR: 'Mod',
  MEMBER: 'Membro',
};

export function getCommunityInitials(name?: string | null): string {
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

export interface CommunityCardProps {
  community: Community;
  onPress: (community: Community) => void;
  onJoin?: (community: Community) => void;
  onRequestJoin?: (community: Community) => void;
  joining?: boolean;
  requestSent?: boolean;
  testID?: string;
}

export function CommunityCard({
  community,
  onPress,
  onJoin,
  onRequestJoin,
  joining = false,
  requestSent = false,
  testID,
}: CommunityCardProps) {
  const { colors, radii, spacing } = useTheme();

  const isPrivate = community.visibility === 'PRIVATE';
  const role = community.currentUserRole ?? null;
  const isMember = role !== null;
  const rankingLabel = RANKING_TYPE_LABELS[community.rankingType] ?? community.rankingType;
  const membersLabel =
    community.membersCount === 1
      ? '1 membro'
      : `${community.membersCount} membros`;

  const roleBadgeVariant: BadgeVariant =
    role === 'OWNER'
      ? 'primary'
      : role === 'ADMIN'
        ? 'warning'
        : role === 'MODERATOR'
          ? 'neutral'
          : 'success';

  const renderRoleIcon = (currentRole: CommunityRole) => {
    switch (currentRole) {
      case 'OWNER':
        return <Crown size={12} color={colors.primary} />;
      case 'ADMIN':
        return <ShieldCheck size={12} color={colors.warningText} />;
      case 'MODERATOR':
        return <Shield size={12} color={colors.textMuted} />;
      case 'MEMBER':
        return <CheckCircle2 size={12} color={colors.success} />;
    }
  };

  return (
    <Pressable
      testID={testID ?? `community-card-${community.id}`}
      accessibilityRole="button"
      onPress={() => onPress(community)}
      style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
    >
      <Card variant="elevated" style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
        {community.bannerUrl ? (
          <Image
            source={{ uri: community.bannerUrl }}
            style={[styles.banner, { backgroundColor: colors.bgSecondary }]}
            resizeMode="cover"
          />
        ) : (
          <View
            style={[
              styles.bannerPlaceholder,
              { backgroundColor: colors.primaryLight },
            ]}
          />
        )}

        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <View style={[styles.headerRow, { gap: spacing.md }]}>
            {community.imageUrl ? (
              <Image
                source={{ uri: community.imageUrl }}
                style={[
                  styles.cover,
                  {
                    borderColor: colors.borderStrong,
                    borderRadius: radii.md,
                    backgroundColor: colors.bgSecondary,
                  },
                ]}
                resizeMode="cover"
              />
            ) : (
              <View
                style={[
                  styles.cover,
                  styles.coverFallback,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.borderStrong,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text variant="h3" color={colors.primary}>
                  {getCommunityInitials(community.name)}
                </Text>
              </View>
            )}

            <View style={[styles.titleCol, { gap: spacing.xs }]}>
              <Text variant="h3" numberOfLines={1}>
                {community.name}
              </Text>
              <View style={[styles.badgesRow, { gap: spacing.xs }]}>
                <Badge
                  label={isPrivate ? 'Privada' : 'Pública'}
                  variant={isPrivate ? 'warning' : 'neutral'}
                  icon={
                    isPrivate ? (
                      <Lock size={11} color={colors.warningText} />
                    ) : (
                      <Globe size={11} color={colors.textMuted} />
                    )
                  }
                />
                {role ? (
                  <Badge
                    label={ROLE_LABELS[role]}
                    variant={roleBadgeVariant}
                    icon={renderRoleIcon(role)}
                  />
                ) : null}
              </View>
            </View>
          </View>

          {community.description && community.description.trim().length > 0 ? (
            <Text variant="bodyMuted" numberOfLines={2}>
              {community.description.trim()}
            </Text>
          ) : null}

          <View style={[styles.footerRow, { gap: spacing.sm, marginTop: spacing.xs }]}>
            <View style={[styles.metaRow, { gap: spacing.md }]}>
              <View style={[styles.metaItem, { gap: spacing.xs }]}>
                <Users size={14} color={colors.textMuted} />
                <Text variant="caption">{membersLabel}</Text>
              </View>
              {rankingLabel ? (
                <View style={[styles.metaItem, { gap: spacing.xs }]}>
                  <Trophy size={14} color={colors.primary} />
                  <Text variant="caption">{rankingLabel}</Text>
                </View>
              ) : null}
            </View>

            {!isMember ? (
              isPrivate ? (
                requestSent ? (
                  <Badge
                    testID={`community-request-sent-${community.id}`}
                    label="Solicitação enviada"
                    variant="warning"
                    icon={<Clock size={12} color={colors.warningText} />}
                  />
                ) : onRequestJoin ? (
                  <Button
                    testID={`community-action-${community.id}`}
                    title="Solicitar entrada"
                    variant="secondary"
                    size="sm"
                    loading={joining}
                    onPress={(e) => {
                      e?.stopPropagation?.();
                      onRequestJoin(community);
                    }}
                  />
                ) : null
              ) : onJoin ? (
                <Button
                  testID={`community-action-${community.id}`}
                  title="Entrar"
                  variant="primary"
                  size="sm"
                  loading={joining}
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    onJoin(community);
                  }}
                />
              ) : null
            ) : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  banner: {
    width: '100%',
    height: 76,
  },
  bannerPlaceholder: {
    width: '100%',
    height: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cover: {
    width: 52,
    height: 52,
    borderWidth: 1.5,
  },
  coverFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

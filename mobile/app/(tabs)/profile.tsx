import React from 'react';
import { StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  CheckCircle2,
  ExternalLink,
  Flame,
  GraduationCap,
  Lock,
  Settings,
  Shield,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react-native';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/theme';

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

function getRoleBadgeLabel(role?: string): string | null {
  if (role === 'SUPER_ADMIN') {
    return 'Super Admin';
  }
  if (role === 'ADMIN') {
    return 'Admin';
  }
  if (role === 'SUPPORT') {
    return 'Suporte';
  }
  return null;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, radii, spacing } = useTheme();

  const initials = getInitials(user?.name);
  const roleLabel = getRoleBadgeLabel(user?.globalRole);

  const handleOpenPublicProfile = () => {
    if (!user?.username) {
      return;
    }
    router.push(`/u/${encodeURIComponent(user.username)}` as Href);
  };

  return (
    <ScreenContainer>
      {/* Profile Header */}
      <View style={[styles.profileHeader, { gap: spacing.sm }]}>
        <LinearGradient
          colors={colors.gradientBrand}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}
        >
          <Text variant="h1" color={colors.textInverse}>
            {initials}
          </Text>
        </LinearGradient>

        <Text variant="h1" style={{ textAlign: 'center', marginTop: spacing.xs }}>
          {user?.name ?? 'Estudante'}
        </Text>
        <Text variant="bodyMuted">{`@${user?.username ?? 'usuario'}`}</Text>

        <View style={[styles.badgesRow, { gap: spacing.sm, marginTop: spacing.xs }]}>
          {roleLabel ? (
            <Badge
              label={roleLabel}
              variant="primary"
              icon={<Shield size={12} color={colors.primary} />}
            />
          ) : null}
          {user?.isPrivate ? (
            <Badge
              label="Conta privada"
              variant="neutral"
              icon={<Lock size={12} color={colors.textMuted} />}
            />
          ) : null}
        </View>
      </View>

      {/* Stats Grid */}
      <Card variant="elevated">
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Estatísticas
        </Text>
        <View style={[styles.statsGrid, { gap: spacing.sm }]}>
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
            <Flame size={16} color={colors.primary} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Sequência
            </Text>
            <Text variant="tabular" style={{ marginTop: 2 }}>
              {formatStreak(user?.currentStreak ?? 0)}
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
            <Trophy size={16} color={colors.primary} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Pontos
            </Text>
            <Text variant="tabular" style={{ marginTop: 2 }}>
              {formatPoints(user?.lifetimePoints ?? 0)}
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
            <Sparkles size={16} color={colors.primary} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Experiência
            </Text>
            <Text variant="tabular" style={{ marginTop: 2 }}>
              {formatXp(user?.totalXp ?? 0)}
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
            <CheckCircle2 size={16} color={colors.primary} />
            <Text variant="caption" style={{ marginTop: spacing.xs }}>
              Check-ins
            </Text>
            <Text variant="tabular" style={{ marginTop: 2 }}>
              {String(user?.checkinsCount ?? 0)}
            </Text>
          </View>
        </View>
      </Card>

      {/* Details Card */}
      <Card>
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Detalhes
        </Text>
        <View style={{ gap: spacing.md }}>
          <View style={styles.detailItem}>
            <GraduationCap size={16} color={colors.primary} />
            <View style={styles.detailText}>
              <Text variant="caption">Instituição</Text>
              <Text variant="body">{user?.institution || 'Não informada'}</Text>
            </View>
          </View>

          <View style={styles.detailItem}>
            <GraduationCap size={16} color={colors.textMuted} />
            <View style={styles.detailText}>
              <Text variant="caption">Curso</Text>
              <Text variant="body">{user?.course || 'Não informado'}</Text>
            </View>
          </View>

          <View style={styles.detailItem}>
            <Target size={16} color={colors.primary} />
            <View style={styles.detailText}>
              <Text variant="caption">Objetivo de estudo</Text>
              <Text variant="body">{user?.studyGoal || 'Nenhum objetivo definido'}</Text>
            </View>
          </View>

          <View
            style={[
              styles.bioBox,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" style={{ marginBottom: spacing.xs }}>
              Bio
            </Text>
            <Text variant={user?.bio ? 'body' : 'bodyMuted'}>
              {user?.bio || 'Nenhuma biografia adicionada ainda.'}
            </Text>
          </View>
        </View>
      </Card>

      {/* Actions */}
      <View style={{ gap: spacing.sm }}>
        <Button
          testID="open-public-profile-button"
          title="Ver perfil público"
          variant="primary"
          fullWidth
          disabled={!user?.username}
          leftIcon={<ExternalLink size={16} color={colors.textInverse} />}
          onPress={handleOpenPublicProfile}
        />
        <Button
          title="Ajustes e segurança"
          variant="secondary"
          fullWidth
          leftIcon={<Settings size={16} color={colors.textMain} />}
          onPress={() => router.push('/(tabs)/settings' as Href)}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  profileHeader: {
    alignItems: 'center',
    paddingTop: 8,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statTile: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  detailText: {
    flex: 1,
    gap: 2,
  },
  bioBox: {
    borderWidth: 1,
  },
});

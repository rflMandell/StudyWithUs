import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Flame,
  Lock,
  Sparkles,
  Target,
  Trophy,
  User as UserIcon,
} from 'lucide-react-native';
import type { User } from '@studywithus/shared/types';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import { getUserByUsernameOrId, ResourceNotFoundError } from '@/services/resourceService';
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

function resolveUserError(error: unknown): ErrorState {
  if (error instanceof ResourceNotFoundError) {
    return {
      title: 'Usuário não encontrado',
      message: 'Não encontramos nenhum perfil com esse nome de usuário.',
    };
  }
  const extracted = extractApiError(
    error,
    'Não foi possível carregar este perfil. Tente novamente em instantes.',
  );
  if (extracted.status === 404) {
    return {
      title: 'Usuário não encontrado',
      message: 'Não encontramos nenhum perfil com esse nome de usuário.',
    };
  }
  if (extracted.status === 403) {
    return {
      title: 'Perfil restrito',
      message: 'Você não tem permissão para visualizar este perfil.',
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

export default function UserProfileScreen() {
  const router = useRouter();
  const { username } = useLocalSearchParams<{ username?: string }>();
  const { user } = useAuth();
  const { colors, radii, spacing } = useTheme();

  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorState | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const trimmedUsername = (username ?? '').trim();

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

    async function loadProfile() {
      if (!trimmedUsername) {
        setProfile(null);
        setError({
          title: 'Usuário não encontrado',
          message: 'O identificador do usuário não foi informado.',
        });
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const data = await getUserByUsernameOrId(trimmedUsername, user);
        if (!cancelled) {
          setProfile(data);
        }
      } catch (err) {
        if (!cancelled) {
          setProfile(null);
          setError(resolveUserError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [trimmedUsername, user, retryToken]);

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
        Perfil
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

  if (error || !profile) {
    const activeError = error ?? {
      title: 'Usuário não encontrado',
      message: 'Não foi possível localizar os dados deste usuário.',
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

  const isSelf = user != null && profile.id === user.id;
  const hasStudyDetails = Boolean(
    profile.institution?.trim() || profile.course?.trim() || profile.studyGoal?.trim(),
  );

  return (
    <ScreenContainer>
      {header}

      {/* Profile Header Card */}
      <Card variant="elevated" style={[styles.profileCard, { gap: spacing.md }]}>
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
          <Text variant="h1" color={colors.primary}>
            {getInitials(profile.name)}
          </Text>
        </View>

        <View style={styles.identityBlock}>
          <Text variant="h2" style={styles.centeredText}>
            {profile.name}
          </Text>
          <Text variant="bodyMuted" color={colors.primary} style={styles.centeredText}>
            @{profile.username}
          </Text>
        </View>

        <View style={[styles.badgesRow, { gap: spacing.sm }]}>
          {isSelf ? (
            <Badge
              label="Seu perfil"
              variant="primary"
              icon={<UserIcon size={12} color={colors.primary} />}
            />
          ) : null}
          {profile.isPrivate ? (
            <Badge
              label="Conta privada"
              variant="warning"
              icon={<Lock size={12} color={colors.warningText} />}
            />
          ) : null}
          {profile.activeTitle ? (
            <Badge
              label={profile.activeTitle}
              variant="neutral"
              icon={<Award size={12} color={colors.textMuted} />}
            />
          ) : null}
          {profile.level != null ? (
            <Badge label={`Nível ${profile.level}`} variant="primary" />
          ) : null}
        </View>

        {profile.bio && profile.bio.trim().length > 0 ? (
          <Text variant="body" style={styles.centeredText}>
            {profile.bio.trim()}
          </Text>
        ) : null}
      </Card>

      {/* Stats Card */}
      <Card variant="premium" style={{ gap: spacing.md }}>
        <Text variant="h3" color="#ffffff">
          Estatísticas de estudo
        </Text>

        <View style={[styles.statsGrid, { gap: spacing.sm }]}>
          <View style={[styles.statTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Flame size={18} color="#fde68a" />
            <Text variant="caption" color="rgba(255,255,255,0.8)" style={styles.statLabel}>
              Ofensiva
            </Text>
            <Text variant="tabular" color="#ffffff" numberOfLines={1}>
              {formatStreak(profile.currentStreak ?? 0)}
            </Text>
          </View>

          <View style={[styles.statTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Trophy size={18} color="#ddd6fe" />
            <Text variant="caption" color="rgba(255,255,255,0.8)" style={styles.statLabel}>
              Pontos
            </Text>
            <Text variant="tabular" color="#ffffff" numberOfLines={1}>
              {formatPoints(profile.lifetimePoints ?? 0)}
            </Text>
          </View>
        </View>

        <View style={[styles.statTileWide, { borderRadius: radii.md, padding: spacing.md }]}>
          <View style={styles.inlineRow}>
            <Sparkles size={18} color="#f5f2ff" />
            <Text variant="caption" color="rgba(255,255,255,0.8)">
              Experiência total
            </Text>
          </View>
          <Text variant="tabular" color="#ffffff">
            {formatXp(profile.totalXp ?? 0)}
          </Text>
        </View>
      </Card>

      {/* Academic & Goal Details */}
      {hasStudyDetails ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="h3">Sobre os estudos</Text>

          {profile.institution?.trim() ? (
            <View style={[styles.infoRow, { gap: spacing.md }]}>
              <View
                style={[
                  styles.infoIcon,
                  { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
                ]}
              >
                <Building2 size={18} color={colors.primary} />
              </View>
              <View style={styles.flexOne}>
                <Text variant="caption">Instituição</Text>
                <Text variant="label">{profile.institution.trim()}</Text>
              </View>
            </View>
          ) : null}

          {profile.course?.trim() ? (
            <View style={[styles.infoRow, { gap: spacing.md }]}>
              <View
                style={[
                  styles.infoIcon,
                  { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
                ]}
              >
                <BookOpen size={18} color={colors.primary} />
              </View>
              <View style={styles.flexOne}>
                <Text variant="caption">Curso</Text>
                <Text variant="label">{profile.course.trim()}</Text>
              </View>
            </View>
          ) : null}

          {profile.studyGoal?.trim() ? (
            <View style={[styles.infoRow, { gap: spacing.md }]}>
              <View
                style={[
                  styles.infoIcon,
                  { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
                ]}
              >
                <Target size={18} color={colors.primary} />
              </View>
              <View style={styles.flexOne}>
                <Text variant="caption">Objetivo de estudo</Text>
                <Text variant="label">{profile.studyGoal.trim()}</Text>
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}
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
  profileCard: {
    alignItems: 'center',
  },
  avatar: {
    width: 80,
    height: 80,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityBlock: {
    alignItems: 'center',
    gap: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
  },
  statTile: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    gap: 4,
  },
  statTileWide: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    marginTop: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
});

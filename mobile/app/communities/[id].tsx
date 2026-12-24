import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Lock,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react-native';
import type { Community } from '@studywithus/shared/types';

import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  getCommunityById,
  joinCommunity,
  ResourceNotFoundError,
} from '@/services/resourceService';
import { useTheme } from '@/theme';

interface ErrorState {
  title: string;
  message: string;
}

const RANKING_TYPE_LABELS: Record<string, string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  ALL_TIME: 'Geral',
};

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

function resolveCommunityError(error: unknown): ErrorState {
  if (error instanceof ResourceNotFoundError) {
    return {
      title: 'Comunidade não encontrada',
      message: 'Essa comunidade pode ter sido removida ou o link está incorreto.',
    };
  }
  const extracted = extractApiError(
    error,
    'Não foi possível carregar os dados da comunidade. Tente novamente.',
  );
  if (extracted.status === 404) {
    return {
      title: 'Comunidade não encontrada',
      message: 'Essa comunidade pode ter sido removida ou o link está incorreto.',
    };
  }
  if (extracted.status === 403) {
    return {
      title: 'Comunidade privada',
      message: 'Você não tem permissão para acessar esta comunidade.',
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

export default function CommunityDetailScreen() {
  const router = useRouter();
  const { id, invite } = useLocalSearchParams<{ id?: string; invite?: string }>();
  const { colors, radii, spacing } = useTheme();

  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorState | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [joining, setJoining] = useState(false);
  const [joinedLocally, setJoinedLocally] = useState(false);
  const [joinSuccess, setJoinSuccess] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const trimmedId = (id ?? '').trim();
  const hasInviteParam = invite !== undefined;
  const trimmedInvite = (invite ?? '').trim();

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

    async function loadCommunity() {
      if (!trimmedId) {
        setCommunity(null);
        setError({
          title: 'Comunidade não encontrada',
          message: 'O identificador da comunidade não foi informado.',
        });
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setJoinError(null);

      try {
        const data = await getCommunityById(trimmedId);
        if (!cancelled) {
          setCommunity(data);
        }
      } catch (err) {
        if (!cancelled) {
          setCommunity(null);
          setError(resolveCommunityError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCommunity();

    return () => {
      cancelled = true;
    };
  }, [trimmedId, retryToken]);

  const handleJoin = useCallback(async () => {
    if (!trimmedId || joining) {
      return;
    }

    setJoining(true);
    setJoinError(null);
    setJoinSuccess(false);

    try {
      await joinCommunity(trimmedId);
      setJoinedLocally(true);
      setJoinSuccess(true);
      try {
        const refreshed = await getCommunityById(trimmedId);
        setCommunity(refreshed);
      } catch {
        setCommunity((prev) =>
          prev
            ? {
                ...prev,
                membersCount: prev.membersCount + 1,
                currentUserRole: prev.currentUserRole ?? 'MEMBER',
              }
            : prev,
        );
      }
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível entrar na comunidade. Tente novamente.',
      );
      setJoinError(extracted.message);
    } finally {
      setJoining(false);
    }
  }, [trimmedId, joining]);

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
        Comunidade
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

  if (error || !community) {
    const activeError = error ?? {
      title: 'Comunidade não encontrada',
      message: 'Não foi possível localizar os dados desta comunidade.',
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

  const isMember = joinedLocally || community.currentUserRole != null;
  const isPrivate = community.visibility === 'PRIVATE';
  const rankingLabel =
    RANKING_TYPE_LABELS[community.rankingType] ?? community.rankingType;
  const membersLabel =
    community.membersCount === 1
      ? '1 membro'
      : `${community.membersCount} membros`;

  return (
    <ScreenContainer>
      {header}

      {hasInviteParam ? (
        <View
          testID="invite-banner"
          style={[
            styles.inviteBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.primary,
              borderRadius: radii.lg,
              padding: spacing.lg,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={[styles.inviteHeader, { gap: spacing.sm }]}>
            <Sparkles size={20} color={colors.primary} />
            <Text variant="label" color={colors.primary} style={styles.flexOne}>
              Você foi convidado para esta comunidade
            </Text>
          </View>
          {trimmedInvite ? (
            <Text variant="caption" color={colors.textMuted}>
              Código de convite: {trimmedInvite}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Card variant="elevated" style={{ gap: spacing.md }}>
        <View style={[styles.communityHeader, { gap: spacing.md }]}>
          <View
            style={[
              styles.emblem,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                borderRadius: radii.lg,
              },
            ]}
          >
            <Text variant="h2" color={colors.primary}>
              {getInitials(community.name)}
            </Text>
          </View>

          <View style={[styles.flexOne, { gap: spacing.xs }]}>
            <Text variant="h2">{community.name}</Text>
            <View style={[styles.badgesRow, { gap: spacing.sm }]}>
              <Badge
                label={isPrivate ? 'Privada' : 'Pública'}
                variant={isPrivate ? 'warning' : 'neutral'}
                icon={
                  isPrivate ? (
                    <Lock size={12} color={colors.warningText} />
                  ) : (
                    <Globe size={12} color={colors.textMuted} />
                  )
                }
              />
              {isMember ? (
                <Badge
                  label="Membro"
                  variant="success"
                  icon={<CheckCircle2 size={12} color={colors.success} />}
                />
              ) : null}
            </View>
          </View>
        </View>

        {community.description && community.description.trim().length > 0 ? (
          <Text variant="body">{community.description.trim()}</Text>
        ) : (
          <Text variant="bodyMuted">Esta comunidade ainda não possui descrição.</Text>
        )}

        {/* Metadata */}
        <View
          style={[
            styles.metaContainer,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={[styles.metaRow, { gap: spacing.sm }]}>
            <Users size={16} color={colors.primary} />
            <Text variant="label">{membersLabel}</Text>
          </View>

          {rankingLabel ? (
            <View style={[styles.metaRow, { gap: spacing.sm }]}>
              <Trophy size={16} color={colors.primary} />
              <Text variant="bodyMuted">Ranking: {rankingLabel}</Text>
            </View>
          ) : null}

          {community.timezone ? (
            <View style={[styles.metaRow, { gap: spacing.sm }]}>
              <Globe size={16} color={colors.textMuted} />
              <Text variant="caption">Fuso horário: {community.timezone}</Text>
            </View>
          ) : null}
        </View>

        {/* Feedback banners */}
        {joinSuccess ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.feedbackBanner,
              {
                backgroundColor: colors.successLight,
                borderColor: colors.success,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <CheckCircle2 size={18} color={colors.success} />
            <Text variant="label" color={colors.success} style={styles.flexOne}>
              Você entrou na comunidade!
            </Text>
          </View>
        ) : null}

        {joinError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.feedbackBanner,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <AlertCircle size={18} color={colors.danger} />
            <Text variant="caption" color={colors.dangerText} style={styles.flexOne}>
              {joinError}
            </Text>
          </View>
        ) : null}

        {/* Action */}
        {!isMember ? (
          <Button
            testID="join-community-button"
            title="Entrar na comunidade"
            variant="primary"
            size="lg"
            fullWidth
            loading={joining}
            onPress={() => {
              void handleJoin();
            }}
          />
        ) : null}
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
  inviteBanner: {
    borderWidth: 1.5,
  },
  inviteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  communityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emblem: {
    width: 60,
    height: 60,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  metaContainer: {
    borderWidth: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  flexOne: {
    flex: 1,
  },
});

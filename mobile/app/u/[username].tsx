import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Clock,
  Flame,
  Lock,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
  User as UserIcon,
  UserPlus,
} from 'lucide-react-native';
import type { FeedItem, FollowStatus, User } from '@studywithus/shared/types';
import {
  formatPoints,
  formatStreak,
  formatXp,
  getAvatarBorderColor,
} from '@studywithus/shared/utils';

import { ImageLightboxModal } from '@/components/social';
import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import {
  followUser,
  getFollowStatus,
  unfollowUser,
} from '@/services/followService';
import { getUserByUsernameOrId, ResourceNotFoundError } from '@/services/resourceService';
import { getUserCheckins } from '@/services/userAccountService';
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

  const [followStatus, setFollowStatus] = useState<FollowStatus>('NONE');
  const [followersCount, setFollowersCount] = useState<number>(0);
  const [followingCount, setFollowingCount] = useState<number>(0);
  const [followBusy, setFollowBusy] = useState(false);

  const [checkins, setCheckins] = useState<FeedItem[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxUrls, setLightboxUrls] = useState<string[]>([]);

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

  const refreshFollowInfo = useCallback(async (targetUserId: string) => {
    try {
      const statusData = await getFollowStatus(targetUserId);
      setFollowStatus(statusData.status);
      setFollowersCount(statusData.followersCount ?? 0);
      setFollowingCount(statusData.followingCount ?? 0);
      return statusData.status;
    } catch {
      return null;
    }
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
      setCheckins([]);
      setFollowStatus('NONE');

      try {
        const data = await getUserByUsernameOrId(trimmedUsername, user);
        if (cancelled) {
          return;
        }
        setProfile(data);

        const isSelfProfile = user != null && data.id === user.id;
        let resolvedStatus: FollowStatus = isSelfProfile ? 'SELF' : 'NONE';

        try {
          const statusData = await getFollowStatus(data.id);
          if (!cancelled) {
            resolvedStatus = statusData.status;
            setFollowStatus(statusData.status);
            setFollowersCount(statusData.followersCount ?? 0);
            setFollowingCount(statusData.followingCount ?? 0);
          }
        } catch {
          // Silent catch preserves compatibility when follow status is unavailable.
        }

        const canViewPrivateContent =
          !data.isPrivate || isSelfProfile || resolvedStatus === 'FOLLOWING';

        if (canViewPrivateContent) {
          try {
            const list = await getUserCheckins(data.id, 10);
            if (!cancelled) {
              setCheckins(list);
            }
          } catch {
            // Silent catch preserves compatibility.
          }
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

  const handleToggleFollow = async () => {
    if (!profile || followBusy) {
      return;
    }
    setFollowBusy(true);
    try {
      const actionResult =
        followStatus === 'FOLLOWING' || followStatus === 'REQUESTED'
          ? await unfollowUser(profile.id)
          : await followUser(profile.id);

      setFollowStatus(actionResult.status);
      const updatedStatus = await refreshFollowInfo(profile.id);
      const effectiveStatus = updatedStatus ?? actionResult.status;

      if (effectiveStatus === 'FOLLOWING') {
        try {
          const list = await getUserCheckins(profile.id, 10);
          setCheckins(list);
        } catch {
          // Ignore silent check-ins refresh failure.
        }
      } else if (profile.isPrivate) {
        setCheckins([]);
      }
    } catch {
      // Keep current button state on error.
    } finally {
      setFollowBusy(false);
    }
  };

  const handleOpenImage = (url?: string | null) => {
    if (!url) {
      return;
    }
    setLightboxUrls([url]);
    setLightboxVisible(true);
  };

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
  const isPrivateLocked = Boolean(
    profile.isPrivate && !isSelf && followStatus !== 'FOLLOWING',
  );
  const borderColor = getAvatarBorderColor(profile.activeAvatarBorder);
  const badges = profile.badges ?? [];
  const hasStudyDetails = Boolean(
    profile.institution?.trim() || profile.course?.trim() || profile.studyGoal?.trim(),
  );

  const followButtonLabel =
    followStatus === 'FOLLOWING'
      ? 'Seguindo'
      : followStatus === 'REQUESTED'
        ? 'Solicitado'
        : profile.isPrivate
          ? 'Solicitar para seguir'
          : 'Seguir';

  const followButtonIcon =
    followStatus === 'FOLLOWING' ? (
      <UserCheck size={16} color={colors.textMain} />
    ) : followStatus === 'REQUESTED' ? (
      <Clock size={16} color={colors.textMain} />
    ) : (
      <UserPlus size={16} color={colors.textInverse} />
    );

  return (
    <ScreenContainer>
      {header}

      {/* Profile Header Card */}
      <Card variant="elevated" style={styles.heroCard}>
        <Pressable
          testID="public-profile-banner"
          disabled={!profile.bannerUrl}
          onPress={() => handleOpenImage(profile.bannerUrl)}
          style={styles.bannerWrapper}
        >
          {profile.bannerUrl ? (
            <Image
              source={{ uri: profile.bannerUrl }}
              style={styles.bannerImage}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={colors.gradientPremium}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.bannerImage}
            />
          )}
        </Pressable>

        <View style={[styles.profileBody, { padding: spacing.lg, gap: spacing.md }]}>
          <Pressable
            testID="public-profile-avatar"
            disabled={!profile.avatarUrl}
            onPress={() => handleOpenImage(profile.avatarUrl)}
            style={[
              styles.avatar,
              {
                backgroundColor: colors.primaryLight,
                borderColor,
                borderRadius: radii.pill,
              },
            ]}
          >
            {profile.avatarUrl ? (
              <Image
                source={{ uri: profile.avatarUrl }}
                style={styles.avatarImage}
                resizeMode="cover"
              />
            ) : (
              <Text variant="h1" color={colors.primary}>
                {getInitials(profile.name)}
              </Text>
            )}
          </Pressable>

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

          <View style={[styles.followCountsRow, { gap: spacing.xl }]}>
            <View style={styles.followCountItem}>
              <Text variant="h3" testID="public-profile-followers-count">
                {String(followersCount)}
              </Text>
              <Text variant="caption">Seguidores</Text>
            </View>
            <View style={styles.followCountItem}>
              <Text variant="h3" testID="public-profile-following-count">
                {String(followingCount)}
              </Text>
              <Text variant="caption">Seguindo</Text>
            </View>
          </View>

          {!isSelf && user ? (
            <Button
              testID="follow-toggle-button"
              title={followButtonLabel}
              variant={
                followStatus === 'FOLLOWING' || followStatus === 'REQUESTED'
                  ? 'secondary'
                  : 'primary'
              }
              fullWidth
              loading={followBusy}
              leftIcon={followButtonIcon}
              onPress={() => {
                void handleToggleFollow();
              }}
            />
          ) : null}

          {profile.bio && profile.bio.trim().length > 0 ? (
            <Text variant="body" style={styles.centeredText}>
              {profile.bio.trim()}
            </Text>
          ) : null}
        </View>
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

      {/* Private Locked State vs Badges + Check-ins */}
      {isPrivateLocked ? (
        <Card
          testID="private-account-locked-card"
          variant="secondary"
          style={[styles.lockedCard, { gap: spacing.sm }]}
        >
          <View
            style={[
              styles.lockIconCircle,
              { backgroundColor: colors.warningLight, borderRadius: radii.pill },
            ]}
          >
            <Lock size={24} color={colors.warningText} />
          </View>
          <Text variant="h3" style={styles.centeredText}>
            Esta conta é privada
          </Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            Siga este perfil para visualizar emblemas e check-ins recentes.
          </Text>
        </Card>
      ) : (
        <>
          <Card testID="public-profile-badges-card" style={{ gap: spacing.md }}>
            <View style={styles.sectionHeader}>
              <Text variant="h3">Emblemas</Text>
              <Badge label={String(badges.length)} variant="neutral" />
            </View>
            {badges.length === 0 ? (
              <Text variant="bodyMuted">Nenhum emblema exibido ainda.</Text>
            ) : (
              <View style={[styles.badgesGrid, { gap: spacing.sm }]}>
                {badges.map((badge) => (
                  <View
                    key={badge.badgeId}
                    style={[
                      styles.badgeTile,
                      {
                        backgroundColor: colors.bgSecondary,
                        borderColor: colors.border,
                        borderRadius: radii.md,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    {badge.imageUrl ? (
                      <Image
                        source={{ uri: badge.imageUrl }}
                        style={styles.badgeImage}
                        resizeMode="contain"
                      />
                    ) : (
                      <Award size={20} color={colors.primary} />
                    )}
                    <Text variant="label" style={{ textAlign: 'center', fontSize: 13 }}>
                      {badge.name}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <Card testID="public-profile-checkins-card" style={{ gap: spacing.md }}>
            <Text variant="h3">Check-ins recentes</Text>
            {checkins.length === 0 ? (
              <Text variant="bodyMuted">Nenhum check-in público encontrado.</Text>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {checkins.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push(`/posts/${encodeURIComponent(item.id)}` as Href)
                    }
                    style={[
                      styles.checkinItem,
                      {
                        backgroundColor: colors.bgSecondary,
                        borderColor: colors.border,
                        borderRadius: radii.md,
                        padding: spacing.md,
                        gap: spacing.xs,
                      },
                    ]}
                  >
                    {item.communityName ? (
                      <Badge label={item.communityName} variant="primary" />
                    ) : null}
                    <Text variant="body" numberOfLines={3}>
                      {item.caption || 'Check-in de estudo'}
                    </Text>
                    <Text variant="caption">
                      {`${item.likesCount ?? 0} curtidas · ${item.commentsCount ?? 0} comentários`}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </Card>
        </>
      )}

      <ImageLightboxModal
        visible={lightboxVisible}
        imageUrls={lightboxUrls}
        onClose={() => setLightboxVisible(false)}
      />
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
  heroCard: {
    padding: 0,
    overflow: 'hidden',
  },
  bannerWrapper: {
    width: '100%',
    height: 108,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  profileBody: {
    alignItems: 'center',
    marginTop: -44,
  },
  avatar: {
    width: 88,
    height: 88,
    borderWidth: 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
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
  followCountsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  followCountItem: {
    alignItems: 'center',
    gap: 2,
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
  lockedCard: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  lockIconCircle: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  badgeTile: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  badgeImage: {
    width: 30,
    height: 30,
  },
  checkinItem: {
    borderWidth: 1,
  },
});

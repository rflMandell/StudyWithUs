import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Award,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronRight,
  Crown,
  Edit3,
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
import type { FeedItem, FollowRequestItem, User } from '@studywithus/shared/types';
import {
  formatPoints,
  formatStreak,
  formatXp,
  getAvatarBorderColor,
} from '@studywithus/shared/utils';

import {
  EditProfileModal,
  FollowRequestsSection,
} from '@/components/profile';
import { ImageLightboxModal } from '@/components/social';
import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/context/SubscriptionContext';
import {
  acceptFollowRequest,
  getFollowStatus,
  getPendingFollowRequests,
  rejectFollowRequest,
} from '@/services/followService';
import { getUserCheckins } from '@/services/userAccountService';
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
  const { user, refreshUser } = useAuth();
  const { isPremium } = useSubscription();
  const { colors, radii, spacing } = useTheme();

  const [localUserOverride, setLocalUserOverride] = useState<User | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [lightboxUrls, setLightboxUrls] = useState<string[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);

  const [followersCount, setFollowersCount] = useState<number>(0);
  const [followingCount, setFollowingCount] = useState<number>(0);
  const [pendingRequests, setPendingRequests] = useState<FollowRequestItem[]>([]);
  const [recentCheckins, setRecentCheckins] = useState<FeedItem[]>([]);

  const activeUser = localUserOverride ?? user;

  useEffect(() => {
    setLocalUserOverride(null);
  }, [user]);

  const loadSocialData = useCallback(async (userId: string) => {
    try {
      const status = await getFollowStatus(userId);
      setFollowersCount(status.followersCount ?? 0);
      setFollowingCount(status.followingCount ?? 0);
    } catch {
      // Silent fallback keeps profile usable even if secondary endpoint fails.
    }

    try {
      const requests = await getPendingFollowRequests();
      setPendingRequests(requests);
    } catch {
      setPendingRequests([]);
    }

    try {
      const checkins = await getUserCheckins(userId, 10);
      setRecentCheckins(checkins);
    } catch {
      setRecentCheckins([]);
    }
  }, []);

  useEffect(() => {
    if (!activeUser?.id) {
      return;
    }
    void loadSocialData(activeUser.id);
  }, [activeUser?.id, loadSocialData]);

  const initials = getInitials(activeUser?.name);
  const roleLabel = getRoleBadgeLabel(activeUser?.globalRole);
  const borderColor = getAvatarBorderColor(activeUser?.activeAvatarBorder);
  const progressPercent = Math.min(100, Math.max(0, activeUser?.progressPercent ?? 0));
  const badges = activeUser?.badges ?? [];

  const handleOpenPublicProfile = () => {
    if (!activeUser?.username) {
      return;
    }
    router.push(`/u/${encodeURIComponent(activeUser.username)}` as Href);
  };

  const handleOpenImage = (url?: string | null) => {
    if (!url) {
      return;
    }
    setLightboxUrls([url]);
    setLightboxVisible(true);
  };

  const handleProfileSaved = (updated: User) => {
    setLocalUserOverride(updated);
    void refreshUser().catch(() => undefined);
  };

  const handleAcceptRequest = async (requestId: string) => {
    await acceptFollowRequest(requestId);
    setPendingRequests((prev) => prev.filter((item) => item.id !== requestId));
    setFollowersCount((prev) => prev + 1);
  };

  const handleRejectRequest = async (requestId: string) => {
    await rejectFollowRequest(requestId);
    setPendingRequests((prev) => prev.filter((item) => item.id !== requestId));
  };

  return (
    <ScreenContainer>
      {/* Banner + Avatar Header */}
      <Card variant="elevated" style={styles.heroCard}>
        <Pressable
          testID="profile-banner-pressable"
          disabled={!activeUser?.bannerUrl}
          onPress={() => handleOpenImage(activeUser?.bannerUrl)}
          style={styles.bannerWrapper}
        >
          {activeUser?.bannerUrl ? (
            <Image
              source={{ uri: activeUser.bannerUrl }}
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

        <View style={[styles.profileHeaderBody, { padding: spacing.lg, gap: spacing.xs }]}>
          <Pressable
            testID="profile-avatar-pressable"
            disabled={!activeUser?.avatarUrl}
            onPress={() => handleOpenImage(activeUser?.avatarUrl)}
            style={[
              styles.avatarOuter,
              {
                borderColor,
                backgroundColor: colors.bgCard,
              },
            ]}
          >
            {activeUser?.avatarUrl ? (
              <Image
                source={{ uri: activeUser.avatarUrl }}
                style={styles.avatarImage}
                resizeMode="cover"
              />
            ) : (
              <LinearGradient
                colors={colors.gradientBrand}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarGradient}
              >
                <Text variant="h1" color={colors.textInverse}>
                  {initials}
                </Text>
              </LinearGradient>
            )}
          </Pressable>

          <Text variant="h1" style={{ textAlign: 'center', marginTop: spacing.xs }}>
            {activeUser?.name ?? 'Estudante'}
          </Text>
          <Text variant="bodyMuted">{`@${activeUser?.username ?? 'usuario'}`}</Text>

          <View style={[styles.badgesRow, { gap: spacing.xs, marginTop: spacing.xs }]}>
            {isPremium ? (
              <Badge
                testID="profile-pro-badge"
                label="PRO"
                variant="primary"
                icon={<Crown size={12} color={colors.primary} />}
              />
            ) : null}
            {activeUser?.level != null ? (
              <Badge label={`Nível ${activeUser.level}`} variant="primary" />
            ) : null}
            {activeUser?.activeTitle ? (
              <Badge
                label={activeUser.activeTitle}
                variant="neutral"
                icon={<Award size={12} color={colors.textMuted} />}
              />
            ) : null}
            {roleLabel ? (
              <Badge
                label={roleLabel}
                variant="primary"
                icon={<Shield size={12} color={colors.primary} />}
              />
            ) : null}
            {activeUser?.isPrivate ? (
              <Badge
                label="Conta privada"
                variant="neutral"
                icon={<Lock size={12} color={colors.textMuted} />}
              />
            ) : null}
          </View>

          {/* XP Progress Bar */}
          {activeUser?.level != null || activeUser?.progressPercent != null ? (
            <View style={{ width: '100%', marginTop: spacing.sm, gap: 4 }}>
              <View style={styles.xpLabelRow}>
                <Text variant="caption">Progresso de XP</Text>
                <Text variant="caption" color={colors.primary}>
                  {`${Math.round(progressPercent)}%`}
                </Text>
              </View>
              <View
                style={[
                  styles.xpTrack,
                  { backgroundColor: colors.bgSecondary, borderRadius: radii.pill },
                ]}
              >
                <View
                  style={[
                    styles.xpFill,
                    {
                      width: `${progressPercent}%`,
                      backgroundColor: colors.primary,
                      borderRadius: radii.pill,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {/* Followers / Following Counts */}
          <View style={[styles.followCountsRow, { gap: spacing.xl, marginTop: spacing.sm }]}>
            <View style={styles.followCountItem}>
              <Text variant="h3" testID="profile-followers-count">
                {String(followersCount)}
              </Text>
              <Text variant="caption">Seguidores</Text>
            </View>
            <View style={styles.followCountItem}>
              <Text variant="h3" testID="profile-following-count">
                {String(followingCount)}
              </Text>
              <Text variant="caption">Seguindo</Text>
            </View>
          </View>

          <View style={{ width: '100%', marginTop: spacing.sm }}>
            <Button
              testID="edit-profile-button"
              title="Editar perfil"
              variant="secondary"
              fullWidth
              disabled={!activeUser}
              leftIcon={<Edit3 size={15} color={colors.textMain} />}
              onPress={() => setEditModalVisible(true)}
            />
          </View>
        </View>
      </Card>

      {/* Upgrade Banner (Free users only) */}
      {!isPremium ? (
        <Pressable
          testID="profile-upgrade-banner"
          accessibilityRole="button"
          onPress={() => router.push('/paywall?source=profile' as Href)}
          style={({ pressed }) => [
            styles.upgradeBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.lg,
              padding: spacing.md,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.upgradeIconBox,
              {
                backgroundColor: colors.primary,
                borderRadius: radii.md,
              },
            ]}
          >
            <Crown size={18} color={colors.textInverse} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="label" color={colors.primary}>
              Seja StudyWithUs Pro
            </Text>
            <Text variant="caption">
              Libere analytics avançados, cosméticos e comunidades ilimitadas.
            </Text>
          </View>
          <ChevronRight size={18} color={colors.primary} />
        </Pressable>
      ) : null}

      {/* Pending Follow Requests */}
      <FollowRequestsSection
        requests={pendingRequests}
        onAccept={handleAcceptRequest}
        onReject={handleRejectRequest}
      />

      {/* Quick Links */}
      <View style={[styles.quickLinksRow, { gap: spacing.sm }]}>
        <Pressable
          testID="profile-link-analytics"
          accessibilityRole="button"
          onPress={() => router.push('/analytics' as Href)}
          style={[
            styles.quickLinkTile,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <BarChart3 size={20} color={colors.primary} />
          <Text variant="caption" color={colors.textMain} style={{ marginTop: 4 }}>
            Analytics
          </Text>
        </Pressable>

        <Pressable
          testID="profile-link-gamification"
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/gamification' as Href)}
          style={[
            styles.quickLinkTile,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Trophy size={20} color={colors.primary} />
          <Text variant="caption" color={colors.textMain} style={{ marginTop: 4 }}>
            Conquistas
          </Text>
        </Pressable>

        <Pressable
          testID="profile-link-notifications"
          accessibilityRole="button"
          onPress={() => router.push('/notifications' as Href)}
          style={[
            styles.quickLinkTile,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Bell size={20} color={colors.primary} />
          <Text variant="caption" color={colors.textMain} style={{ marginTop: 4 }}>
            Avisos
          </Text>
        </Pressable>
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
              {formatStreak(activeUser?.currentStreak ?? 0)}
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
              {formatPoints(activeUser?.lifetimePoints ?? 0)}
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
              {formatXp(activeUser?.totalXp ?? 0)}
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
              {String(activeUser?.checkinsCount ?? 0)}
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
              <Text variant="body">{activeUser?.institution || 'Não informada'}</Text>
            </View>
          </View>

          <View style={styles.detailItem}>
            <GraduationCap size={16} color={colors.textMuted} />
            <View style={styles.detailText}>
              <Text variant="caption">Curso</Text>
              <Text variant="body">{activeUser?.course || 'Não informado'}</Text>
            </View>
          </View>

          <View style={styles.detailItem}>
            <Target size={16} color={colors.primary} />
            <View style={styles.detailText}>
              <Text variant="caption">Objetivo de estudo</Text>
              <Text variant="body">
                {activeUser?.studyGoal || 'Nenhum objetivo definido'}
              </Text>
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
            <Text variant={activeUser?.bio ? 'body' : 'bodyMuted'}>
              {activeUser?.bio || 'Nenhuma biografia adicionada ainda.'}
            </Text>
          </View>
        </View>
      </Card>

      {/* Badges Grid */}
      <Card>
        <View style={[styles.sectionHeader, { marginBottom: spacing.md }]}>
          <Text variant="h3">Emblemas</Text>
          <Badge label={String(badges.length)} variant="neutral" />
        </View>
        {badges.length === 0 ? (
          <Text variant="bodyMuted">
            Continue estudando e completando desafios para conquistar emblemas.
          </Text>
        ) : (
          <View style={[styles.badgesGrid, { gap: spacing.sm }]}>
            {badges.map((badge) => (
              <View
                key={badge.badgeId}
                testID={`profile-badge-${badge.badgeId}`}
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
                  <Award size={22} color={colors.primary} />
                )}
                <Text variant="label" style={{ textAlign: 'center', fontSize: 13 }}>
                  {badge.name}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Recent Check-ins */}
      <Card>
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Check-ins recentes
        </Text>
        {recentCheckins.length === 0 ? (
          <Text variant="bodyMuted">Nenhum check-in publicado ainda.</Text>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {recentCheckins.map((item) => (
              <Pressable
                key={item.id}
                testID={`profile-checkin-${item.id}`}
                accessibilityRole="button"
                onPress={() => router.push(`/posts/${encodeURIComponent(item.id)}` as Href)}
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

      {/* Actions */}
      <View style={{ gap: spacing.sm }}>
        <Button
          testID="open-public-profile-button"
          title="Ver perfil público"
          variant="primary"
          fullWidth
          disabled={!activeUser?.username}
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

      {activeUser ? (
        <EditProfileModal
          visible={editModalVisible}
          user={activeUser}
          onClose={() => setEditModalVisible(false)}
          onSaved={handleProfileSaved}
        />
      ) : null}

      <ImageLightboxModal
        visible={lightboxVisible}
        imageUrls={lightboxUrls}
        onClose={() => setLightboxVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    padding: 0,
    overflow: 'hidden',
  },
  bannerWrapper: {
    width: '100%',
    height: 112,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  profileHeaderBody: {
    alignItems: 'center',
    marginTop: -46,
  },
  avatarOuter: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 4,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  xpLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  xpTrack: {
    width: '100%',
    height: 8,
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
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
  quickLinksRow: {
    flexDirection: 'row',
  },
  quickLinkTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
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
    width: 32,
    height: 32,
  },
  checkinItem: {
    borderWidth: 1,
  },
  upgradeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  upgradeIconBox: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

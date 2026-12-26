import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Flag,
  Flame,
  Globe,
  Lock,
  LogOut,
  MessageSquare,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  X,
} from 'lucide-react-native';
import type {
  Challenge,
  Community,
  CommunityJoinRequest,
  CommunityMember,
  CommunityRole,
  CommunityStreak,
  FeedItem,
  RankingEntry,
  ReportTargetType,
  UserRankingPosition,
} from '@studywithus/shared/types';
import { formatRelativeTime } from '@studywithus/shared/utils';

import {
  CommunityChallengesTab,
  CommunityModerationTab,
  CommunityRankingTab,
  CommunitySettingsModal,
  getCommunityInitials,
  RANKING_TYPE_LABELS,
  ReportContentModal,
  ROLE_LABELS,
} from '@/components/communities';
import { ImageLightboxModal } from '@/components/social';
import { Badge, Button, Card, ScreenContainer, Text, type BadgeVariant } from '@/components/ui';
import { AuthContext } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import { deleteCheckin } from '@/services/checkinService';
import {
  approveJoinRequest,
  canDeleteCommunityCheckin,
  canEditCommunitySettings,
  canManageJoinRequests,
  canManageMember,
  canModerateReportsAndAudit,
  getAssignableRoles,
  getCommunityFeed,
  getCommunityRanking,
  getCommunityStreak,
  getMyCommunityRankingPosition,
  isOwner,
  leaveCommunity,
  listCommunityChallenges,
  listCommunityMembers,
  listJoinRequests,
  rejectJoinRequest,
  removeCommunityMember,
  requestJoinCommunity,
  updateMemberRole,
} from '@/services/communityService';
import {
  getCommunityById,
  joinCommunity,
  ResourceNotFoundError,
} from '@/services/resourceService';
import { useTheme } from '@/theme';

type CommunityTab =
  | 'feed'
  | 'ranking'
  | 'challenges'
  | 'members'
  | 'requests'
  | 'moderation';

interface ErrorState {
  title: string;
  message: string;
}

interface ReportTarget {
  type: ReportTargetType;
  id: string;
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

function getRoleBadgeVariant(role: CommunityRole): BadgeVariant {
  switch (role) {
    case 'OWNER':
      return 'primary';
    case 'ADMIN':
      return 'warning';
    case 'MODERATOR':
      return 'neutral';
    case 'MEMBER':
      return 'success';
  }
}

export default function CommunityDetailScreen() {
  const router = useRouter();
  const { id, invite } = useLocalSearchParams<{ id?: string; invite?: string }>();
  const { colors, radii, spacing } = useTheme();
  const authContext = useContext(AuthContext);
  const currentUserId = authContext?.user?.id ?? null;

  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorState | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Primary join / leave state
  const [joining, setJoining] = useState(false);
  const [joinedLocally, setJoinedLocally] = useState(false);
  const [joinSuccess, setJoinSuccess] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Active tab
  const [activeTab, setActiveTab] = useState<CommunityTab>('feed');

  // Secondary data
  const [streak, setStreak] = useState<CommunityStreak | null>(null);
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [rankingEntries, setRankingEntries] = useState<RankingEntry[]>([]);
  const [myPosition, setMyPosition] = useState<UserRankingPosition | null>(null);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [joinRequests, setJoinRequests] = useState<CommunityJoinRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [actingRequestId, setActingRequestId] = useState<string | null>(null);
  const [actingMemberId, setActingMemberId] = useState<string | null>(null);

  // Modals
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [roleModalMember, setRoleModalMember] = useState<CommunityMember | null>(null);
  const [lightboxUrls, setLightboxUrls] = useState<string[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);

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

  // Load main community details via resourceService (legacy contract)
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

  const effectiveRole: CommunityRole | null =
    community?.currentUserRole ?? (joinedLocally ? 'MEMBER' : null);
  const isMember = joinedLocally || community?.currentUserRole != null;
  const canSettings = canEditCommunitySettings(effectiveRole);
  const canRequests = canManageJoinRequests(effectiveRole);
  const canModeration = canModerateReportsAndAudit(effectiveRole);
  const assignableRoles = getAssignableRoles(effectiveRole);

  // Guard activeTab if role drops
  useEffect(() => {
    if (activeTab === 'requests' && !canRequests) {
      setActiveTab('feed');
    } else if (activeTab === 'moderation' && !canModeration) {
      setActiveTab('feed');
    }
  }, [activeTab, canRequests, canModeration]);

  // Load secondary streak silently
  useEffect(() => {
    if (!community || !isMember) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await getCommunityStreak(community.id);
        if (!cancelled) {
          setStreak(data);
        }
      } catch {
        // Secondary fetch fails silently
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [community?.id, isMember]);

  // Load active tab secondary data silently
  const loadFeed = useCallback(async (communityId: string) => {
    setFeedLoading(true);
    try {
      const response = await getCommunityFeed(communityId, null, 20);
      setFeedItems(response.content);
    } catch {
      setFeedItems([]);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  const loadRanking = useCallback(async (communityId: string) => {
    setRankingLoading(true);
    try {
      const [rankingRes, posRes] = await Promise.all([
        getCommunityRanking(communityId, 0, 20).catch(() => null),
        getMyCommunityRankingPosition(communityId).catch(() => null),
      ]);
      setRankingEntries(rankingRes?.content ?? []);
      setMyPosition(posRes ?? null);
    } catch {
      setRankingEntries([]);
      setMyPosition(null);
    } finally {
      setRankingLoading(false);
    }
  }, []);

  const loadChallenges = useCallback(async (communityId: string) => {
    setChallengesLoading(true);
    try {
      const data = await listCommunityChallenges(communityId);
      setChallenges(data);
    } catch {
      setChallenges([]);
    } finally {
      setChallengesLoading(false);
    }
  }, []);

  const loadMembers = useCallback(async (communityId: string) => {
    setMembersLoading(true);
    try {
      const response = await listCommunityMembers(communityId, 0, 50);
      setMembers(response.content);
    } catch {
      setMembers([]);
    } finally {
      setMembersLoading(false);
    }
  }, []);

  const loadJoinRequests = useCallback(async (communityId: string) => {
    setRequestsLoading(true);
    try {
      const response = await listJoinRequests(communityId, 'PENDING', 0, 20);
      setJoinRequests(response.content);
    } catch {
      setJoinRequests([]);
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!community) {
      return;
    }
    if (activeTab === 'feed') {
      void loadFeed(community.id);
    } else if (activeTab === 'ranking') {
      void loadRanking(community.id);
    } else if (activeTab === 'challenges') {
      void loadChallenges(community.id);
    } else if (activeTab === 'members') {
      void loadMembers(community.id);
    } else if (activeTab === 'requests' && canRequests) {
      void loadJoinRequests(community.id);
    }
  }, [
    community?.id,
    activeTab,
    canRequests,
    loadFeed,
    loadRanking,
    loadChallenges,
    loadMembers,
    loadJoinRequests,
  ]);

  // Handlers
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

  const handleRequestJoin = useCallback(async () => {
    if (!trimmedId || joining) {
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      await requestJoinCommunity(trimmedId);
      setRequestSent(true);
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível solicitar entrada. Tente novamente.',
      );
      setJoinError(extracted.message);
    } finally {
      setJoining(false);
    }
  }, [trimmedId, joining]);

  const handleLeave = useCallback(async () => {
    if (!community || leaving) {
      return;
    }
    setLeaving(true);
    setJoinError(null);
    try {
      await leaveCommunity(community.id);
      setJoinedLocally(false);
      setJoinSuccess(false);
      setCommunity((prev) =>
        prev
          ? {
              ...prev,
              currentUserRole: null,
              membersCount: Math.max(0, prev.membersCount - 1),
            }
          : prev,
      );
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível sair da comunidade.',
      );
      setJoinError(extracted.message);
    } finally {
      setLeaving(false);
    }
  }, [community, leaving]);

  const handleDeletePost = useCallback(async (postId: string) => {
    try {
      await deleteCheckin(postId);
      setFeedItems((prev) => prev.filter((item) => item.id !== postId));
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível remover a publicação.',
      );
      setJoinError(extracted.message);
    }
  }, []);

  const handleApproveRequest = useCallback(
    async (requestId: string) => {
      if (!community || actingRequestId) {
        return;
      }
      setActingRequestId(requestId);
      try {
        await approveJoinRequest(community.id, requestId);
        setJoinRequests((prev) => prev.filter((req) => req.id !== requestId));
        setCommunity((prev) =>
          prev ? { ...prev, membersCount: prev.membersCount + 1 } : prev,
        );
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível aprovar a solicitação.',
        );
        setJoinError(extracted.message);
      } finally {
        setActingRequestId(null);
      }
    },
    [community, actingRequestId],
  );

  const handleRejectRequest = useCallback(
    async (requestId: string) => {
      if (!community || actingRequestId) {
        return;
      }
      setActingRequestId(requestId);
      try {
        await rejectJoinRequest(community.id, requestId);
        setJoinRequests((prev) => prev.filter((req) => req.id !== requestId));
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível recusar a solicitação.',
        );
        setJoinError(extracted.message);
      } finally {
        setActingRequestId(null);
      }
    },
    [community, actingRequestId],
  );

  const applyRoleChange = useCallback(
    async (member: CommunityMember, nextRole: CommunityRole) => {
      if (!community || actingMemberId) {
        return;
      }
      setActingMemberId(member.userId);
      try {
        const updated = await updateMemberRole(community.id, member.userId, nextRole);
        setMembers((prev) =>
          prev.map((item) =>
            item.userId === member.userId ? { ...item, role: updated.role } : item,
          ),
        );
        setRoleModalMember(null);
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível atualizar o cargo do membro.',
        );
        setJoinError(extracted.message);
      } finally {
        setActingMemberId(null);
      }
    },
    [community, actingMemberId],
  );

  const handleSelectRole = useCallback(
    (member: CommunityMember, nextRole: CommunityRole) => {
      if (nextRole === 'OWNER') {
        Alert.alert(
          'Transferir propriedade',
          `Deseja transferir a propriedade da comunidade para ${member.name || member.username}?`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Transferir',
              style: 'destructive',
              onPress: () => {
                void applyRoleChange(member, nextRole);
              },
            },
          ],
        );
        return;
      }
      void applyRoleChange(member, nextRole);
    },
    [applyRoleChange],
  );

  const handleRemoveMember = useCallback(
    async (member: CommunityMember) => {
      if (!community || actingMemberId) {
        return;
      }
      setActingMemberId(member.userId);
      try {
        await removeCommunityMember(community.id, member.userId);
        setMembers((prev) => prev.filter((item) => item.userId !== member.userId));
        setCommunity((prev) =>
          prev
            ? { ...prev, membersCount: Math.max(0, prev.membersCount - 1) }
            : prev,
        );
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível remover o membro.',
        );
        setJoinError(extracted.message);
      } finally {
        setActingMemberId(null);
      }
    },
    [community, actingMemberId],
  );

  const openLightbox = (url: string) => {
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

  const isPrivate = community.visibility === 'PRIVATE';
  const rankingLabel =
    RANKING_TYPE_LABELS[community.rankingType] ?? community.rankingType;
  const membersLabel =
    community.membersCount === 1
      ? '1 membro'
      : `${community.membersCount} membros`;

  const visibleTabs: ReadonlyArray<{
    key: CommunityTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'feed',
      label: 'Feed',
      icon: (
        <MessageSquare
          size={14}
          color={activeTab === 'feed' ? colors.primary : colors.textMuted}
        />
      ),
    },
    {
      key: 'ranking',
      label: 'Ranking',
      icon: (
        <Trophy
          size={14}
          color={activeTab === 'ranking' ? colors.primary : colors.textMuted}
        />
      ),
    },
    {
      key: 'challenges',
      label: 'Desafios',
      icon: (
        <Target
          size={14}
          color={activeTab === 'challenges' ? colors.primary : colors.textMuted}
        />
      ),
    },
    {
      key: 'members',
      label: 'Membros',
      icon: (
        <Users
          size={14}
          color={activeTab === 'members' ? colors.primary : colors.textMuted}
        />
      ),
    },
    ...(canRequests
      ? [
          {
            key: 'requests' as const,
            label: 'Solicitações',
            icon: (
              <Clock
                size={14}
                color={activeTab === 'requests' ? colors.primary : colors.textMuted}
              />
            ),
          },
        ]
      : []),
    ...(canModeration
      ? [
          {
            key: 'moderation' as const,
            label: 'Moderação',
            icon: (
              <ShieldAlert
                size={14}
                color={activeTab === 'moderation' ? colors.primary : colors.textMuted}
              />
            ),
          },
        ]
      : []),
  ];

  const renderRoleBadge = (role: CommunityRole) => {
    const icon =
      role === 'OWNER' ? (
        <Crown size={12} color={colors.primary} />
      ) : role === 'ADMIN' ? (
        <ShieldCheck size={12} color={colors.warningText} />
      ) : role === 'MODERATOR' ? (
        <Shield size={12} color={colors.textMuted} />
      ) : (
        <CheckCircle2 size={12} color={colors.success} />
      );
    return (
      <Badge
        label={ROLE_LABELS[role]}
        variant={getRoleBadgeVariant(role)}
        icon={icon}
      />
    );
  };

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

      {/* Hero Card */}
      <Card variant="elevated" style={{ padding: 0, overflow: 'hidden' }}>
        {community.bannerUrl ? (
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel="Ver banner"
            onPress={() => {
              if (community.bannerUrl) {
                openLightbox(community.bannerUrl);
              }
            }}
          >
            <Image
              source={{ uri: community.bannerUrl }}
              style={[styles.banner, { backgroundColor: colors.bgSecondary }]}
              resizeMode="cover"
            />
          </Pressable>
        ) : null}

        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={[styles.communityHeader, { gap: spacing.md }]}>
            {community.imageUrl ? (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Ver capa"
                onPress={() => {
                  if (community.imageUrl) {
                    openLightbox(community.imageUrl);
                  }
                }}
              >
                <Image
                  source={{ uri: community.imageUrl }}
                  style={[
                    styles.emblem,
                    {
                      borderColor: colors.borderStrong,
                      borderRadius: radii.lg,
                    },
                  ]}
                  resizeMode="cover"
                />
              </Pressable>
            ) : (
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
                  {getCommunityInitials(community.name)}
                </Text>
              </View>
            )}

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
                {isMember && effectiveRole ? renderRoleBadge(effectiveRole) : null}
              </View>
            </View>
          </View>

          {community.description && community.description.trim().length > 0 ? (
            <Text variant="body">{community.description.trim()}</Text>
          ) : (
            <Text variant="bodyMuted">Esta comunidade ainda não possui descrição.</Text>
          )}

          {/* Streak pill */}
          {streak ? (
            <View
              testID="community-streak-pill"
              style={[
                styles.streakBanner,
                {
                  backgroundColor: colors.warningLight,
                  borderColor: colors.warningBorder,
                  borderRadius: radii.md,
                  padding: spacing.sm + 2,
                  gap: spacing.sm,
                },
              ]}
            >
              <Flame size={18} color={colors.warningText} />
              <Text variant="label" color={colors.warningText}>
                Ofensiva: {streak.currentStreak} dias
              </Text>
              <Text variant="caption" color={colors.warningText}>
                Recorde: {streak.longestStreak} dias
              </Text>
            </View>
          ) : null}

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

          {/* Contextual action buttons */}
          {!isMember ? (
            isPrivate ? (
              requestSent ? (
                <Badge
                  label="Solicitação enviada"
                  variant="warning"
                  icon={<Clock size={14} color={colors.warningText} />}
                />
              ) : (
                <Button
                  testID="request-join-button"
                  title="Solicitar entrada"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={joining}
                  onPress={() => {
                    void handleRequestJoin();
                  }}
                />
              )
            ) : (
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
            )
          ) : (
            <View style={[styles.actionsWrap, { gap: spacing.sm }]}>
              {canSettings ? (
                <Button
                  testID="community-settings-button"
                  title="Configurações"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Settings size={15} color={colors.textMain} />}
                  onPress={() => setSettingsVisible(true)}
                />
              ) : null}

              {!isOwner(effectiveRole) ? (
                <Button
                  testID="leave-community-button"
                  title="Sair"
                  variant="secondary"
                  size="sm"
                  loading={leaving}
                  leftIcon={<LogOut size={15} color={colors.danger} />}
                  textStyle={{ color: colors.danger }}
                  onPress={() => {
                    void handleLeave();
                  }}
                />
              ) : null}

              <Button
                testID="report-community-button"
                title="Denunciar"
                variant="ghost"
                size="sm"
                leftIcon={<Flag size={15} color={colors.textMuted} />}
                textStyle={{ color: colors.textMuted }}
                onPress={() =>
                  setReportTarget({ type: 'COMMUNITY', id: community.id })
                }
              />
            </View>
          )}
        </View>
      </Card>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tabsBar, { gap: spacing.xs }]}
      >
        {visibleTabs.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              testID={`community-tab-${tab.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tabChip,
                {
                  borderRadius: radii.pill,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected
                    ? colors.primaryLight
                    : colors.bgSecondary,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  gap: spacing.xs,
                },
              ]}
            >
              {tab.icon}
              <Text
                variant="label"
                color={selected ? colors.primary : colors.textMuted}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Tab Content */}
      {activeTab === 'feed' ? (
        <View style={{ gap: spacing.md }} testID="community-feed-tab">
          {feedLoading ? (
            <View style={[styles.centerTab, { gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="bodyMuted">Carregando feed...</Text>
            </View>
          ) : feedItems.length === 0 ? (
            <Card variant="secondary" style={[styles.centerTab, { gap: spacing.xs }]}>
              <MessageSquare size={24} color={colors.textMuted} />
              <Text variant="label">Nenhuma publicação ainda</Text>
              <Text variant="bodyMuted" style={styles.centeredText}>
                Seja o primeiro a compartilhar um check-in de estudo nesta comunidade!
              </Text>
            </Card>
          ) : (
            feedItems.map((item) => {
              const canDelete = canDeleteCommunityCheckin(
                effectiveRole,
                item.userId,
                currentUserId,
              );
              return (
                <Card
                  key={item.id}
                  testID={`community-feed-post-${item.id}`}
                  style={{ gap: spacing.sm }}
                >
                  <Pressable
                    onPress={() =>
                      router.push(`/posts/${encodeURIComponent(item.id)}` as Href)
                    }
                    style={{ gap: spacing.sm }}
                  >
                    <View style={styles.postHeader}>
                      <View style={styles.flexOne}>
                        <Text variant="label">
                          {item.authorName || item.authorUsername || 'Estudante'}
                        </Text>
                        <Text variant="caption">
                          {item.authorUsername ? `@${item.authorUsername} · ` : ''}
                          {formatRelativeTime(item.createdAt)}
                        </Text>
                      </View>
                    </View>
                    {item.caption ? <Text variant="body">{item.caption}</Text> : null}
                  </Pressable>

                  <View style={[styles.actionsWrap, { gap: spacing.xs }]}>
                    {isMember ? (
                      <Button
                        testID={`report-post-${item.id}`}
                        title="Denunciar"
                        variant="ghost"
                        size="sm"
                        leftIcon={<Flag size={13} color={colors.textMuted} />}
                        textStyle={{ color: colors.textMuted }}
                        onPress={() =>
                          setReportTarget({ type: 'CHECKIN', id: item.id })
                        }
                      />
                    ) : null}
                    {canDelete ? (
                      <Button
                        testID={`delete-post-${item.id}`}
                        title="Excluir"
                        variant="ghost"
                        size="sm"
                        leftIcon={<Trash2 size={13} color={colors.danger} />}
                        textStyle={{ color: colors.danger }}
                        onPress={() => {
                          void handleDeletePost(item.id);
                        }}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === 'ranking' ? (
        <CommunityRankingTab
          entries={rankingEntries}
          myPosition={myPosition}
          currentUserId={currentUserId}
          loading={rankingLoading}
        />
      ) : null}

      {activeTab === 'challenges' ? (
        <CommunityChallengesTab
          communityId={community.id}
          challenges={challenges}
          userRole={effectiveRole}
          loading={challengesLoading}
          onChallengesChange={setChallenges}
        />
      ) : null}

      {activeTab === 'members' ? (
        <View style={{ gap: spacing.sm }} testID="community-members-tab">
          {membersLoading ? (
            <View style={[styles.centerTab, { gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="bodyMuted">Carregando membros...</Text>
            </View>
          ) : members.length === 0 ? (
            <Card variant="secondary" style={[styles.centerTab, { gap: spacing.xs }]}>
              <Users size={24} color={colors.textMuted} />
              <Text variant="label">Nenhum membro listado</Text>
            </Card>
          ) : (
            members.map((member) => {
              const manageable = canManageMember(
                effectiveRole,
                member.role,
                currentUserId,
                member.userId,
              );
              const busy = actingMemberId === member.userId;

              return (
                <Card
                  key={member.userId}
                  testID={`member-row-${member.userId}`}
                  style={{ padding: spacing.md, gap: spacing.sm }}
                >
                  <View style={[styles.memberRow, { gap: spacing.md }]}>
                    {member.avatarUrl ? (
                      <Image
                        source={{ uri: member.avatarUrl }}
                        style={styles.memberAvatar}
                      />
                    ) : (
                      <View
                        style={[
                          styles.memberAvatar,
                          styles.memberAvatarFallback,
                          { backgroundColor: colors.primaryLight },
                        ]}
                      >
                        <Text variant="label" color={colors.primary}>
                          {getCommunityInitials(member.name || member.username)}
                        </Text>
                      </View>
                    )}

                    <View style={styles.flexOne}>
                      <Text variant="label" numberOfLines={1}>
                        {member.name || member.username}
                      </Text>
                      <Text variant="caption" numberOfLines={1}>
                        @{member.username}
                      </Text>
                    </View>

                    {renderRoleBadge(member.role)}
                  </View>

                  {manageable && assignableRoles.length > 0 ? (
                    <View style={[styles.actionsWrap, { gap: spacing.xs }]}>
                      <Button
                        testID={`manage-role-${member.userId}`}
                        title="Alterar cargo"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onPress={() => setRoleModalMember(member)}
                      />
                      <Button
                        testID={`remove-member-${member.userId}`}
                        title="Remover"
                        variant="danger"
                        size="sm"
                        loading={busy}
                        leftIcon={<UserMinus size={13} color={colors.textInverse} />}
                        onPress={() => {
                          void handleRemoveMember(member);
                        }}
                      />
                    </View>
                  ) : null}
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === 'requests' && canRequests ? (
        <View style={{ gap: spacing.sm }} testID="community-requests-tab">
          {requestsLoading ? (
            <View style={[styles.centerTab, { gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="bodyMuted">Carregando solicitações...</Text>
            </View>
          ) : joinRequests.length === 0 ? (
            <Card variant="secondary" style={[styles.centerTab, { gap: spacing.xs }]}>
              <CheckCircle2 size={24} color={colors.success} />
              <Text variant="label">Nenhuma solicitação pendente</Text>
            </Card>
          ) : (
            joinRequests.map((req) => {
              const busy = actingRequestId === req.id;
              return (
                <Card
                  key={req.id}
                  testID={`join-request-${req.id}`}
                  style={{ padding: spacing.md, gap: spacing.sm }}
                >
                  <View style={styles.postHeader}>
                    <View style={styles.flexOne}>
                      <Text variant="label">Usuário: {req.userId}</Text>
                      <Text variant="caption">
                        {formatRelativeTime(req.createdAt)}
                      </Text>
                    </View>
                    <Badge label="Pendente" variant="warning" />
                  </View>

                  <View style={[styles.actionsWrap, { gap: spacing.sm }]}>
                    <Button
                      testID={`approve-request-${req.id}`}
                      title="Aprovar"
                      variant="primary"
                      size="sm"
                      loading={busy}
                      leftIcon={<Check size={14} color={colors.textInverse} />}
                      onPress={() => {
                        void handleApproveRequest(req.id);
                      }}
                    />
                    <Button
                      testID={`reject-request-${req.id}`}
                      title="Recusar"
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      leftIcon={<X size={14} color={colors.textInverse} />}
                      onPress={() => {
                        void handleRejectRequest(req.id);
                      }}
                    />
                  </View>
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === 'moderation' && canModeration ? (
        <CommunityModerationTab communityId={community.id} />
      ) : null}

      {/* Role picker modal */}
      <Modal
        visible={roleModalMember !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRoleModalMember(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setRoleModalMember(null)}
          />
          <Card
            variant="elevated"
            style={[styles.roleDialog, { gap: spacing.md }]}
          >
            <View style={styles.postHeader}>
              <Text variant="h3">Alterar cargo</Text>
              <Pressable
                onPress={() => setRoleModalMember(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
              >
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            {roleModalMember ? (
              <View style={{ gap: spacing.xs }}>
                <Text variant="bodyMuted">
                  Selecione o novo cargo para {roleModalMember.name || roleModalMember.username}:
                </Text>
                {assignableRoles.map((roleOption) => {
                  const isCurrent = roleModalMember.role === roleOption;
                  return (
                    <Pressable
                      key={roleOption}
                      testID={`assign-role-${roleOption}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isCurrent }}
                      onPress={() => handleSelectRole(roleModalMember, roleOption)}
                      style={[
                        styles.roleOption,
                        {
                          borderRadius: radii.md,
                          borderColor: isCurrent ? colors.primary : colors.border,
                          backgroundColor: isCurrent
                            ? colors.primaryLight
                            : colors.bgSecondary,
                          padding: spacing.md,
                        },
                      ]}
                    >
                      <Text
                        variant="label"
                        color={isCurrent ? colors.primary : colors.textMain}
                      >
                        {ROLE_LABELS[roleOption]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </Card>
        </View>
      </Modal>

      {/* Settings modal (OWNER only) */}
      {canSettings ? (
        <CommunitySettingsModal
          visible={settingsVisible}
          community={community}
          onClose={() => setSettingsVisible(false)}
          onSaved={(updated) => setCommunity(updated)}
        />
      ) : null}

      {/* Report modal */}
      {reportTarget ? (
        <ReportContentModal
          visible
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          onClose={() => setReportTarget(null)}
        />
      ) : null}

      {/* Image Lightbox */}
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
  centerTab: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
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
  banner: {
    width: '100%',
    height: 120,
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
    overflow: 'hidden',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  streakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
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
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  tabsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  memberAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(9, 7, 15, 0.55)',
  },
  roleDialog: {
    width: '100%',
  },
  roleOption: {
    borderWidth: 1.5,
  },
  flexOne: {
    flex: 1,
  },
});

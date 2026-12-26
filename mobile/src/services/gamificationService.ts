import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  BadgeCatalogItem,
  CommunityStreak,
  CosmeticItem,
  EquipCosmeticData,
  LeagueDivision,
  LeagueDivisionInfo,
  LeagueHistoryEntry,
  LeagueLeaderboardEntry,
  LeagueOutcome,
  LeagueView,
  LeagueZone,
  PagedResponse,
  PointTransaction,
  PointTransactionType,
  RankingEntry,
  UserBadge,
  UserLevel,
  UserPointsSummary,
  UserRankingPosition,
  UserStreak,
} from '@studywithus/shared/types';
import { LEVEL_COSMETIC_CATALOG } from '@studywithus/shared/utils';

import { api } from './api';

export interface DivisionMeta {
  label: string;
  color: string;
  bgColor: string;
  tier: number;
}

export interface LeagueZoneMeta {
  label: string;
  color: string;
  bgColor: string;
}

export interface LeagueOutcomeMeta {
  label: string;
  color: string;
}

export interface MergedBadgeItem {
  id: string;
  name: string;
  description: string;
  imageUrl?: string | null;
  unlocked: boolean;
  awardedAt?: string;
}

export interface MergedCosmeticItem extends CosmeticItem {
  unlocked: boolean;
}

export interface MergedCosmeticsCatalog {
  titles: MergedCosmeticItem[];
  borders: MergedCosmeticItem[];
}

export const DIVISION_META: Record<LeagueDivision, DivisionMeta> = {
  BRONZE: {
    label: 'Bronze',
    color: '#b45309',
    bgColor: 'rgba(205, 127, 50, 0.14)',
    tier: 1,
  },
  SILVER: {
    label: 'Prata',
    color: '#64748b',
    bgColor: 'rgba(148, 163, 184, 0.18)',
    tier: 2,
  },
  GOLD: {
    label: 'Ouro',
    color: '#ca8a04',
    bgColor: 'rgba(234, 179, 8, 0.16)',
    tier: 3,
  },
  DIAMOND: {
    label: 'Diamante',
    color: '#0891b2',
    bgColor: 'rgba(6, 182, 212, 0.14)',
    tier: 4,
  },
  MASTER: {
    label: 'Mestre',
    color: '#7c3aed',
    bgColor: 'rgba(124, 58, 237, 0.14)',
    tier: 5,
  },
};

export function getLeagueZoneMeta(zone: LeagueZone): LeagueZoneMeta {
  switch (zone) {
    case 'PROMOTION':
      return {
        label: 'Zona de Promoção',
        color: '#059669',
        bgColor: 'rgba(16, 185, 129, 0.14)',
      };
    case 'RELEGATION':
      return {
        label: 'Zona de Rebaixamento',
        color: '#dc2626',
        bgColor: 'rgba(239, 68, 68, 0.14)',
      };
    case 'SAFE':
      return {
        label: 'Zona Segura',
        color: '#64748b',
        bgColor: 'rgba(100, 116, 139, 0.14)',
      };
  }
}

export function getLeagueOutcomeMeta(outcome: LeagueOutcome): LeagueOutcomeMeta {
  switch (outcome) {
    case 'PROMOTED':
      return { label: 'Promovido', color: '#059669' };
    case 'RELEGATED':
      return { label: 'Rebaixado', color: '#dc2626' };
    case 'STAYED':
      return { label: 'Mantido', color: '#64748b' };
  }
}

export function getPointTransactionLabel(type: PointTransactionType): string {
  switch (type) {
    case 'CHECKIN':
      return 'Check-in';
    case 'CHALLENGE':
      return 'Desafio';
    case 'BONUS':
      return 'Bônus';
    case 'REVERSAL':
      return 'Estorno';
    case 'ADMIN_ADJUSTMENT':
      return 'Ajuste Admin';
  }
}

export function mergeBadgesCatalog(
  catalog: BadgeCatalogItem[],
  earned: UserBadge[]
): MergedBadgeItem[] {
  const earnedById = new Map<string, UserBadge>();
  for (const badge of earned) {
    earnedById.set(badge.badgeId, badge);
  }

  const seenIds = new Set<string>();
  const unlockedItems: MergedBadgeItem[] = [];
  const lockedItems: MergedBadgeItem[] = [];

  for (const item of catalog) {
    seenIds.add(item.id);
    const earnedBadge = earnedById.get(item.id);
    if (earnedBadge) {
      unlockedItems.push({
        id: item.id,
        name: item.name || earnedBadge.name,
        description: item.description || earnedBadge.description,
        imageUrl: item.imageUrl ?? earnedBadge.imageUrl ?? null,
        unlocked: true,
        awardedAt: earnedBadge.awardedAt,
      });
    } else {
      lockedItems.push({
        id: item.id,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl ?? null,
        unlocked: false,
      });
    }
  }

  for (const badge of earned) {
    if (!seenIds.has(badge.badgeId)) {
      unlockedItems.push({
        id: badge.badgeId,
        name: badge.name,
        description: badge.description,
        imageUrl: badge.imageUrl ?? null,
        unlocked: true,
        awardedAt: badge.awardedAt,
      });
    }
  }

  return [...unlockedItems, ...lockedItems];
}

export function mergeCosmeticsCatalog(
  level: number,
  unlocked: CosmeticItem[],
  isPremium = false
): MergedCosmeticsCatalog {
  const unlockedCodes = new Set(unlocked.map((item) => item.code));
  const mergedByCode = new Map<string, MergedCosmeticItem>();

  for (const item of LEVEL_COSMETIC_CATALOG) {
    const isUnlocked = item.premiumOnly
      ? isPremium
      : unlockedCodes.has(item.code) || level >= item.unlockedAtLevel;
    mergedByCode.set(item.code, {
      ...item,
      unlocked: isUnlocked,
    });
  }

  for (const item of unlocked) {
    if (!mergedByCode.has(item.code)) {
      mergedByCode.set(item.code, {
        ...item,
        unlocked: item.premiumOnly ? isPremium : true,
      });
    }
  }

  const allItems = Array.from(mergedByCode.values()).sort(
    (a, b) => a.unlockedAtLevel - b.unlockedAtLevel
  );

  return {
    titles: allItems.filter((item) => item.type === 'TITLE'),
    borders: allItems.filter((item) => item.type === 'AVATAR_BORDER'),
  };
}

export async function getMyLeague(): Promise<LeagueView> {
  const response = await api.get<LeagueView>(API_ENDPOINTS.LEAGUES.ME);
  return response.data;
}

export async function getLeaguePool(poolId: string): Promise<LeagueLeaderboardEntry[]> {
  const response = await api.get<LeagueLeaderboardEntry[]>(
    API_ENDPOINTS.LEAGUES.POOL(poolId)
  );
  return response.data;
}

export async function getMyLeagueHistory(): Promise<LeagueHistoryEntry[]> {
  const response = await api.get<LeagueHistoryEntry[]>(API_ENDPOINTS.LEAGUES.HISTORY);
  return response.data;
}

export async function getLeagueDivisions(): Promise<LeagueDivisionInfo[]> {
  const response = await api.get<LeagueDivisionInfo[]>(API_ENDPOINTS.LEAGUES.DIVISIONS);
  return response.data;
}

export async function getCommunityRanking(
  communityId: string,
  page = 0,
  size = 20
): Promise<PagedResponse<RankingEntry>> {
  const response = await api.get<PagedResponse<RankingEntry>>(
    API_ENDPOINTS.RANKING.BY_COMMUNITY(communityId),
    { params: { page, size } }
  );
  return response.data;
}

export async function getMyCommunityRanking(
  communityId: string
): Promise<UserRankingPosition> {
  const response = await api.get<UserRankingPosition>(
    API_ENDPOINTS.RANKING.ME(communityId)
  );
  return response.data;
}

export async function getBadgeCatalog(): Promise<BadgeCatalogItem[]> {
  const response = await api.get<BadgeCatalogItem[]>(API_ENDPOINTS.BADGES.CATALOG);
  return response.data;
}

export async function getUserBadges(userId: string): Promise<UserBadge[]> {
  const response = await api.get<UserBadge[]>(API_ENDPOINTS.USERS.BADGES(userId));
  return response.data;
}

export async function getMyLevel(): Promise<UserLevel> {
  const response = await api.get<UserLevel>(API_ENDPOINTS.USERS.LEVEL);
  return response.data;
}

export async function getUserLevel(userId: string): Promise<UserLevel> {
  const response = await api.get<UserLevel>(API_ENDPOINTS.USERS.USER_LEVEL(userId));
  return response.data;
}

export async function equipCosmetics(data: EquipCosmeticData): Promise<UserLevel> {
  const response = await api.patch<UserLevel>(API_ENDPOINTS.USERS.COSMETICS, data);
  return response.data;
}

export async function getUserStreak(): Promise<UserStreak> {
  const response = await api.get<UserStreak>(API_ENDPOINTS.USERS.STREAK);
  return response.data;
}

export async function getCommunityStreak(communityId: string): Promise<CommunityStreak> {
  const response = await api.get<CommunityStreak>(
    API_ENDPOINTS.STREAKS.COMMUNITY_ME(communityId)
  );
  return response.data;
}

export async function getPointsSummary(): Promise<UserPointsSummary> {
  const response = await api.get<UserPointsSummary>(API_ENDPOINTS.POINTS.SUMMARY);
  return response.data;
}

export async function getPointsHistory(
  page = 0,
  size = 20
): Promise<PagedResponse<PointTransaction>> {
  const response = await api.get<PagedResponse<PointTransaction>>(
    API_ENDPOINTS.POINTS.HISTORY,
    { params: { page, size } }
  );
  return response.data;
}

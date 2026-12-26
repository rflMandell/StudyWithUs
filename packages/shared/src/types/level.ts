export type CosmeticType = 'TITLE' | 'AVATAR_BORDER';

export interface CosmeticItem {
  code: string;
  displayName: string;
  type: CosmeticType;
  unlockedAtLevel: number;
  premiumOnly?: boolean;
}

export interface UserLevel {
  userId: string;
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  activeTitle?: string | null;
  activeAvatarBorder?: string | null;
  unlockedCosmetics: CosmeticItem[];
}

export interface EquipCosmeticData {
  title?: string;
  avatarBorder?: string;
}

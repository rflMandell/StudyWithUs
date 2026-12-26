import type { CosmeticItem } from '../types/level';

export const DEFAULT_AVATAR_BORDER_COLOR = '#e2e8f0';

export const AVATAR_BORDER_COLORS = {
  BORDER_BRONZE: '#cd7f32',
  BORDER_SILVER: '#94a3b8',
  BORDER_GOLD: '#eab308',
  BORDER_EMERALD: '#10b981',
  BORDER_DIAMOND: '#06b6d4',
  BORDER_AURORA: '#8b5cf6',
  BORDER_PRO_ROYAL: '#7c3aed',
  BORDER_PRO_NEBULA: '#ec4899',
} as const;

export type AvatarBorderCode = keyof typeof AVATAR_BORDER_COLORS;

export const LEVEL_COSMETIC_CATALOG: readonly CosmeticItem[] = [
  { code: 'TITLE_CALOURO', displayName: 'Calouro', type: 'TITLE', unlockedAtLevel: 1 },
  { code: 'BORDER_NONE', displayName: 'Sem Borda', type: 'AVATAR_BORDER', unlockedAtLevel: 1 },
  {
    code: 'TITLE_ESTUDANTE_DEDICADO',
    displayName: 'Estudante Dedicado',
    type: 'TITLE',
    unlockedAtLevel: 2,
  },
  {
    code: 'BORDER_BRONZE',
    displayName: 'Borda Bronze',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 2,
  },
  {
    code: 'TITLE_EXPLORADOR_SABER',
    displayName: 'Explorador do Saber',
    type: 'TITLE',
    unlockedAtLevel: 3,
  },
  {
    code: 'BORDER_SILVER',
    displayName: 'Borda Prata',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 3,
  },
  {
    code: 'TITLE_ESTRATEGISTA',
    displayName: 'Estrategista Acadêmico',
    type: 'TITLE',
    unlockedAtLevel: 4,
  },
  {
    code: 'BORDER_GOLD',
    displayName: 'Borda Ouro',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 4,
  },
  {
    code: 'TITLE_MESTRE_CONSISTENCIA',
    displayName: 'Mestre da Consistência',
    type: 'TITLE',
    unlockedAtLevel: 5,
  },
  {
    code: 'BORDER_EMERALD',
    displayName: 'Borda Esmeralda',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 5,
  },
  { code: 'TITLE_ERUDITO', displayName: 'Erudito', type: 'TITLE', unlockedAtLevel: 7 },
  {
    code: 'BORDER_DIAMOND',
    displayName: 'Borda Diamante',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 7,
  },
  {
    code: 'TITLE_LENDA_ESTUDOS',
    displayName: 'Lenda dos Estudos',
    type: 'TITLE',
    unlockedAtLevel: 10,
  },
  {
    code: 'BORDER_AURORA',
    displayName: 'Borda Aurora',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 10,
  },
  {
    code: 'TITLE_PRO_SCHOLAR',
    displayName: 'Estudante Pro',
    type: 'TITLE',
    unlockedAtLevel: 1,
    premiumOnly: true,
  },
  {
    code: 'TITLE_PRO_VISIONARY',
    displayName: 'Visionário Pro',
    type: 'TITLE',
    unlockedAtLevel: 1,
    premiumOnly: true,
  },
  {
    code: 'BORDER_PRO_ROYAL',
    displayName: 'Borda Real Pro',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 1,
    premiumOnly: true,
  },
  {
    code: 'BORDER_PRO_NEBULA',
    displayName: 'Borda Nebulosa Pro',
    type: 'AVATAR_BORDER',
    unlockedAtLevel: 1,
    premiumOnly: true,
  },
] as const;

export function getAvatarBorderColor(borderCode?: string | null): string {
  if (!borderCode) {
    return DEFAULT_AVATAR_BORDER_COLOR;
  }
  if (Object.prototype.hasOwnProperty.call(AVATAR_BORDER_COLORS, borderCode)) {
    return AVATAR_BORDER_COLORS[borderCode as AvatarBorderCode];
  }
  return DEFAULT_AVATAR_BORDER_COLOR;
}

export const DEFAULT_AVATAR_BORDER_COLOR = '#e2e8f0';

export const AVATAR_BORDER_COLORS = {
  BORDER_BRONZE: '#cd7f32',
  BORDER_SILVER: '#94a3b8',
  BORDER_GOLD: '#eab308',
  BORDER_EMERALD: '#10b981',
  BORDER_DIAMOND: '#06b6d4',
  BORDER_AURORA: '#8b5cf6',
} as const;

export type AvatarBorderCode = keyof typeof AVATAR_BORDER_COLORS;

export function getAvatarBorderColor(borderCode?: string | null): string {
  if (!borderCode) {
    return DEFAULT_AVATAR_BORDER_COLOR;
  }
  if (Object.prototype.hasOwnProperty.call(AVATAR_BORDER_COLORS, borderCode)) {
    return AVATAR_BORDER_COLORS[borderCode as AvatarBorderCode];
  }
  return DEFAULT_AVATAR_BORDER_COLOR;
}

import { describe, expect, it } from 'vitest';
import {
  AVATAR_BORDER_COLORS,
  DEFAULT_AVATAR_BORDER_COLOR,
  LEVEL_COSMETIC_CATALOG,
  getAvatarBorderColor,
} from '../utils/cosmetics';

describe('cosmetics', () => {
  it('returns exact color for every defined border code', () => {
    expect(getAvatarBorderColor('BORDER_BRONZE')).toBe(AVATAR_BORDER_COLORS.BORDER_BRONZE);
    expect(getAvatarBorderColor('BORDER_SILVER')).toBe(AVATAR_BORDER_COLORS.BORDER_SILVER);
    expect(getAvatarBorderColor('BORDER_GOLD')).toBe(AVATAR_BORDER_COLORS.BORDER_GOLD);
    expect(getAvatarBorderColor('BORDER_EMERALD')).toBe(AVATAR_BORDER_COLORS.BORDER_EMERALD);
    expect(getAvatarBorderColor('BORDER_DIAMOND')).toBe(AVATAR_BORDER_COLORS.BORDER_DIAMOND);
    expect(getAvatarBorderColor('BORDER_AURORA')).toBe(AVATAR_BORDER_COLORS.BORDER_AURORA);
    expect(getAvatarBorderColor('BORDER_PRO_ROYAL')).toBe(AVATAR_BORDER_COLORS.BORDER_PRO_ROYAL);
    expect(getAvatarBorderColor('BORDER_PRO_NEBULA')).toBe(AVATAR_BORDER_COLORS.BORDER_PRO_NEBULA);
  });

  it('includes the four Pro cosmetics marked as premiumOnly at level 1', () => {
    const proItems = LEVEL_COSMETIC_CATALOG.filter((item) => item.premiumOnly);
    expect(proItems.map((item) => item.code)).toEqual([
      'TITLE_PRO_SCHOLAR',
      'TITLE_PRO_VISIONARY',
      'BORDER_PRO_ROYAL',
      'BORDER_PRO_NEBULA',
    ]);
    for (const item of proItems) {
      expect(item.unlockedAtLevel).toBe(1);
      expect(item.premiumOnly).toBe(true);
    }
  });

  it('returns default color for null, undefined, empty, or unknown border codes', () => {
    expect(getAvatarBorderColor(null)).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor(undefined)).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('BORDER_UNKNOWN')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('toString')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
  });
});

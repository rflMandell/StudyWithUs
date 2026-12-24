import { describe, expect, it } from 'vitest';
import {
  AVATAR_BORDER_COLORS,
  DEFAULT_AVATAR_BORDER_COLOR,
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
  });

  it('returns default color for null, undefined, empty, or unknown border codes', () => {
    expect(getAvatarBorderColor(null)).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor(undefined)).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('BORDER_UNKNOWN')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
    expect(getAvatarBorderColor('toString')).toBe(DEFAULT_AVATAR_BORDER_COLOR);
  });
});

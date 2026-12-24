import type { ViewStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ColorTokens {
  bgMain: string;
  bgCard: string;
  bgSecondary: string;
  bgSecondaryHover: string;
  border: string;
  borderStrong: string;
  textMain: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primaryHover: string;
  primarySolid: string;
  primarySolidHover: string;
  primaryLight: string;
  lilac: string;
  lavender: string;
  lavenderSoft: string;
  gradientBrand: readonly [string, string, string];
  gradientPremium: readonly [string, string, string];
  surfaceGlass: string;
  danger: string;
  dangerLight: string;
  dangerText: string;
  dangerBorder: string;
  success: string;
  successLight: string;
  warningLight: string;
  warningText: string;
  warningBorder: string;
}

export interface ShadowTokens {
  sm: ViewStyle;
  md: ViewStyle;
  glow: ViewStyle;
}

export const lightColors: ColorTokens = {
  bgMain: '#ffffff',
  bgCard: '#ffffff',
  bgSecondary: '#f6f3fc',
  bgSecondaryHover: '#ece6fa',
  border: '#e9e2f8',
  borderStrong: '#d8ccf4',
  textMain: '#120d1d',
  textMuted: '#665c7a',
  textInverse: '#ffffff',
  primary: '#7c3aed',
  primaryHover: '#6d28d9',
  primarySolid: '#7c3aed',
  primarySolidHover: '#6d28d9',
  primaryLight: '#f3ecff',
  lilac: '#a855f7',
  lavender: '#c4b5fd',
  lavenderSoft: '#ede9fe',
  gradientBrand: ['#7c3aed', '#9333ea', '#a855f7'] as const,
  gradientPremium: ['#6d28d9', '#9333ea', '#c084fc'] as const,
  surfaceGlass: 'rgba(255, 255, 255, 0.8)',
  danger: '#ef4444',
  dangerLight: '#fef2f2',
  dangerText: '#991b1b',
  dangerBorder: '#fecaca',
  success: '#10b981',
  successLight: '#ecfdf5',
  warningLight: '#fffbeb',
  warningText: '#92400e',
  warningBorder: '#fde68a',
};

export const darkColors: ColorTokens = {
  bgMain: '#09070f',
  bgCard: '#110e1a',
  bgSecondary: '#1a1528',
  bgSecondaryHover: '#241d38',
  border: '#261f3a',
  borderStrong: '#3a2e58',
  textMain: '#f5f2ff',
  textMuted: '#a398bd',
  textInverse: '#ffffff',
  primary: '#a78bfa',
  primaryHover: '#c4b5fd',
  primarySolid: '#8b5cf6',
  primarySolidHover: '#7c3aed',
  primaryLight: 'rgba(167, 139, 250, 0.14)',
  lilac: '#c084fc',
  lavender: '#ddd6fe',
  lavenderSoft: 'rgba(196, 181, 253, 0.12)',
  gradientBrand: ['#7c3aed', '#9333ea', '#a855f7'] as const,
  gradientPremium: ['#5b21b6', '#7c3aed', '#a855f7'] as const,
  surfaceGlass: 'rgba(9, 7, 15, 0.8)',
  danger: '#f87171',
  dangerLight: '#450a0a',
  dangerText: '#fca5a5',
  dangerBorder: '#7f1d1d',
  success: '#34d399',
  successLight: 'rgba(16, 185, 129, 0.14)',
  warningLight: 'rgba(217, 119, 6, 0.16)',
  warningText: '#fbbf24',
  warningBorder: 'rgba(217, 119, 6, 0.35)',
};

export const radii = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
} as const;

export const typography = {
  families: {
    sansRegular: 'Inter_400Regular',
    sansMedium: 'Inter_500Medium',
    sansSemiBold: 'Inter_600SemiBold',
    sansBold: 'Inter_700Bold',
    displayMedium: 'PlusJakartaSans_500Medium',
    displaySemiBold: 'PlusJakartaSans_600SemiBold',
    displayBold: 'PlusJakartaSans_700Bold',
    displayExtraBold: 'PlusJakartaSans_800ExtraBold',
  },
  sizes: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
  },
  lineHeights: {
    xs: 16,
    sm: 20,
    base: 24,
    lg: 26,
    xl: 28,
    '2xl': 30,
    '3xl': 36,
  },
} as const;

export const lightShadows: ShadowTokens = {
  sm: {
    shadowColor: '#120d1d',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
  },
  glow: {
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
};

export const darkShadows: ShadowTokens = {
  sm: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 6,
  },
  glow: {
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
};

export interface ThemeTokens {
  colors: ColorTokens;
  radii: typeof radii;
  spacing: typeof spacing;
  typography: typeof typography;
  shadows: ShadowTokens;
}

export function getThemeTokens(resolvedTheme: ResolvedTheme): ThemeTokens {
  return {
    colors: resolvedTheme === 'dark' ? darkColors : lightColors,
    radii,
    spacing,
    typography,
    shadows: resolvedTheme === 'dark' ? darkShadows : lightShadows,
  };
}

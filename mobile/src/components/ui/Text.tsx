import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme';

export type TextVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'body'
  | 'bodyMuted'
  | 'label'
  | 'caption'
  | 'tabular';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: string;
}

export function Text({ variant = 'body', color, style, ...rest }: TextProps) {
  const { colors, typography } = useTheme();

  const variantStyles: Record<TextVariant, TextStyle> = {
    display: {
      fontFamily: typography.families.displayExtraBold,
      fontSize: typography.sizes['3xl'],
      lineHeight: typography.lineHeights['3xl'],
      letterSpacing: -0.6,
      color: colors.textMain,
    },
    h1: {
      fontFamily: typography.families.displayBold,
      fontSize: typography.sizes['2xl'],
      lineHeight: typography.lineHeights['2xl'],
      letterSpacing: -0.4,
      color: colors.textMain,
    },
    h2: {
      fontFamily: typography.families.displayBold,
      fontSize: typography.sizes.xl,
      lineHeight: typography.lineHeights.xl,
      letterSpacing: -0.3,
      color: colors.textMain,
    },
    h3: {
      fontFamily: typography.families.displaySemiBold,
      fontSize: typography.sizes.lg,
      lineHeight: typography.lineHeights.lg,
      letterSpacing: -0.2,
      color: colors.textMain,
    },
    body: {
      fontFamily: typography.families.sansRegular,
      fontSize: typography.sizes.base,
      lineHeight: typography.lineHeights.base,
      color: colors.textMain,
    },
    bodyMuted: {
      fontFamily: typography.families.sansRegular,
      fontSize: typography.sizes.sm,
      lineHeight: typography.lineHeights.sm,
      color: colors.textMuted,
    },
    label: {
      fontFamily: typography.families.sansSemiBold,
      fontSize: typography.sizes.sm,
      lineHeight: typography.lineHeights.sm,
      color: colors.textMain,
    },
    caption: {
      fontFamily: typography.families.sansMedium,
      fontSize: typography.sizes.xs,
      lineHeight: typography.lineHeights.xs,
      color: colors.textMuted,
    },
    tabular: {
      fontFamily: typography.families.displayBold,
      fontSize: typography.sizes.lg,
      lineHeight: typography.lineHeights.lg,
      fontVariant: ['tabular-nums'],
      color: colors.textMain,
    },
  };

  return (
    <RNText
      style={[variantStyles[variant], color ? { color } : null, style]}
      {...rest}
    />
  );
}

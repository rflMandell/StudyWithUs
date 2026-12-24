import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Text } from './Text';

export type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export interface BadgeProps extends ViewProps {
  label: string;
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, variant = 'primary', icon, style, ...rest }: BadgeProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const palette: Record<BadgeVariant, { bg: string; text: string; border: string }> = {
    primary: {
      bg: colors.primaryLight,
      text: colors.primary,
      border: colors.borderStrong,
    },
    success: {
      bg: colors.successLight,
      text: colors.success,
      border: colors.success,
    },
    warning: {
      bg: colors.warningLight,
      text: colors.warningText,
      border: colors.warningBorder,
    },
    danger: {
      bg: colors.dangerLight,
      text: colors.dangerText,
      border: colors.dangerBorder,
    },
    neutral: {
      bg: colors.bgSecondary,
      text: colors.textMuted,
      border: colors.border,
    },
  };

  const current = palette[variant];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: current.bg,
          borderColor: current.border,
          borderRadius: radii.pill,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: spacing.xs,
        },
        style,
      ]}
      {...rest}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text
        style={{
          color: current.text,
          fontFamily: typography.families.sansSemiBold,
          fontSize: typography.sizes.xs,
          lineHeight: typography.lineHeights.xs,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    gap: 5,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

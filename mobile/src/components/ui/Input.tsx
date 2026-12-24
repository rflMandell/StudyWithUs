import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputFocusEventData,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme';
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  error,
  helperText,
  containerStyle,
  style,
  onFocus,
  onBlur,
  accessibilityLabel,
  ...rest
}: InputProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = (event: NativeSyntheticEvent<TextInputFocusEventData>) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: NativeSyntheticEvent<TextInputFocusEventData>) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const borderColor = error ? colors.danger : isFocused ? colors.primary : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text variant="label" style={{ marginBottom: spacing.xs + 2 }}>
          {label}
        </Text>
      ) : null}

      <TextInput
        accessibilityLabel={accessibilityLabel ?? label}
        placeholderTextColor={colors.textMuted}
        onFocus={handleFocus}
        onBlur={handleBlur}
        style={[
          styles.input,
          {
            backgroundColor: colors.bgSecondary,
            borderColor,
            borderRadius: radii.md,
            color: colors.textMain,
            fontFamily: typography.families.sansRegular,
            fontSize: typography.sizes.base,
            paddingHorizontal: spacing.md + 2,
            paddingVertical: spacing.md,
          },
          style,
        ]}
        {...rest}
      />

      {error ? (
        <Text
          variant="caption"
          color={colors.dangerText}
          accessibilityRole="alert"
          style={{ marginTop: spacing.xs }}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text variant="caption" style={{ marginTop: spacing.xs }}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  input: {
    borderWidth: 1.5,
    minHeight: 46,
  },
});

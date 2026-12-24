import React from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollViewProps?: Omit<ScrollViewProps, 'contentContainerStyle'>;
}

export function ScreenContainer({
  children,
  scrollable = true,
  edges = ['top', 'left', 'right', 'bottom'],
  style,
  contentContainerStyle,
  scrollViewProps,
}: ScreenContainerProps) {
  const { colors, spacing } = useTheme();

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.safeArea, { backgroundColor: colors.bgMain }, style]}
    >
      {scrollable ? (
        <ScrollView
          contentContainerStyle={[
            {
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.lg,
              gap: spacing.lg,
            },
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          {...scrollViewProps}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.staticContainer,
            {
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.lg,
            },
            contentContainerStyle,
          ]}
        >
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  staticContainer: {
    flex: 1,
  },
});

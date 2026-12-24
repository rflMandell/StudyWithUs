import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type Href, Redirect } from 'expo-router';

import { Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/theme';

export default function IndexScreen() {
  const { status, needsOnboarding } = useAuth();
  const { colors, spacing } = useTheme();

  if (status === 'loading') {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.bgMain, gap: spacing.sm },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="h3">StudyWithUs</Text>
      </View>
    );
  }

  if (status === 'authenticated') {
    return (
      <Redirect href={(needsOnboarding ? '/(auth)/onboarding' : '/(tabs)') as Href} />
    );
  }

  return <Redirect href={'/(auth)/login' as Href} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

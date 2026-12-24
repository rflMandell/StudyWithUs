import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Link } from 'expo-router';

import { Button, ScreenContainer, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export default function NotFoundScreen() {
  const { spacing } = useTheme();

  return (
    <ScreenContainer scrollable={false}>
      <View style={[styles.container, { gap: spacing.md }]}>
        <Text variant="display">404</Text>
        <Text variant="h2" style={{ textAlign: 'center' }}>
          Página não encontrada
        </Text>
        <Text variant="bodyMuted" style={{ textAlign: 'center', marginBottom: spacing.sm }}>
          O caminho acessado não existe neste aplicativo.
        </Text>
        <Link href="/" asChild>
          <Button title="Voltar para o início" variant="primary" />
        </Link>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

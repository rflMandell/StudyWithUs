import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { Compass, Users } from 'lucide-react-native';

import { Badge, Button, Card, Input, ScreenContainer, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export default function CommunitiesScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const [communityId, setCommunityId] = useState('');

  const trimmedId = communityId.trim();

  const handleOpenCommunity = () => {
    if (!trimmedId) {
      return;
    }
    router.push(`/communities/${encodeURIComponent(trimmedId)}` as Href);
  };

  return (
    <ScreenContainer>
      <View style={{ gap: spacing.xs }}>
        <Badge
          label="Comunidades"
          variant="primary"
          icon={<Users size={12} color={colors.primary} />}
        />
        <Text variant="display" style={{ marginTop: spacing.xs }}>
          Comunidades
        </Text>
        <Text variant="bodyMuted">
          Conecte-se com grupos de estudo e acompanhe metas em conjunto.
        </Text>
      </View>

      <Card variant="elevated">
        <Text variant="h3" style={{ marginBottom: spacing.xs }}>
          Abrir por ID ou link
        </Text>
        <Text variant="bodyMuted" style={{ marginBottom: spacing.md }}>
          Informe o identificador de uma comunidade para abrir diretamente a rota de deep link.
        </Text>

        <View style={{ gap: spacing.md }}>
          <Input
            label="ID da comunidade"
            placeholder="ID da comunidade"
            autoCapitalize="none"
            autoCorrect={false}
            value={communityId}
            onChangeText={setCommunityId}
            onSubmitEditing={handleOpenCommunity}
            returnKeyType="go"
            testID="community-id-input"
          />
          <Button
            testID="open-community-button"
            title="Abrir comunidade"
            variant="primary"
            fullWidth
            disabled={!trimmedId}
            onPress={handleOpenCommunity}
          />
        </View>
      </Card>

      <Card variant="secondary">
        <View style={[styles.infoHeader, { marginBottom: spacing.sm }]}>
          <Compass size={18} color={colors.primary} />
          <Text variant="h3">Próximas fases</Text>
        </View>
        <Text variant="bodyMuted">
          Nas Fases 3 e 4 você poderá explorar comunidades públicas, acompanhar o feed de
          estudos, interagir com publicações e gerenciar moderação direto pelo aplicativo.
        </Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

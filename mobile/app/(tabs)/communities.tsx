import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, Compass, Plus, Search, Users } from 'lucide-react-native';
import type { Community } from '@studywithus/shared/types';

import { CommunityCard, CreateCommunityModal } from '@/components/communities';
import { Badge, Button, Card, Input, ScreenContainer, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import { listMyCommunitiesPage } from '@/services/communityService';
import { useTheme } from '@/theme';

export default function CommunitiesScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();

  const [communities, setCommunities] = useState<Community[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createVisible, setCreateVisible] = useState(false);

  const fetchCommunities = useCallback(
    async (query: string, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await listMyCommunitiesPage(query || undefined, 0, 20);
        setCommunities(response.content);
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível carregar suas comunidades. Tente novamente.',
        );
        setError(extracted.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchCommunities(activeSearch);
  }, [activeSearch, fetchCommunities]);

  const handleSearchSubmit = () => {
    setActiveSearch(searchInput.trim());
  };

  const handleOpenCommunity = useCallback(
    (community: Community) => {
      router.push(`/communities/${encodeURIComponent(community.id)}` as Href);
    },
    [router],
  );

  const handleCreated = useCallback((created: Community) => {
    setCommunities((prev) => [created, ...prev]);
  }, []);

  return (
    <ScreenContainer
      scrollViewProps={{
        refreshControl: (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void fetchCommunities(activeSearch, true);
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        ),
      }}
    >
      {/* Header */}
      <View style={{ gap: spacing.xs }}>
        <Badge
          label="Comunidades"
          variant="primary"
          icon={<Users size={12} color={colors.primary} />}
        />
        <View style={styles.titleRow}>
          <Text variant="display" style={styles.flexOne}>
            Minhas Comunidades
          </Text>
          <Button
            testID="new-community-button"
            title="+ Nova"
            variant="primary"
            size="sm"
            leftIcon={<Plus size={14} color={colors.textInverse} />}
            onPress={() => setCreateVisible(true)}
          />
        </View>
        <Text variant="bodyMuted">
          Acompanhe seus grupos de estudo, rankings e desafios diários.
        </Text>
      </View>

      {/* Actions & Search */}
      <View style={{ gap: spacing.sm }}>
        <Button
          testID="explore-communities-button"
          title="Explorar comunidades"
          variant="secondary"
          fullWidth
          leftIcon={<Compass size={16} color={colors.primary} />}
          onPress={() => router.push('/explore' as Href)}
        />

        <View style={[styles.searchRow, { gap: spacing.sm }]}>
          <View style={styles.flexOne}>
            <Input
              testID="my-communities-search-input"
              placeholder="Buscar nas suas comunidades..."
              value={searchInput}
              onChangeText={(text) => {
                setSearchInput(text);
                if (!text.trim() && activeSearch) {
                  setActiveSearch('');
                }
              }}
              onSubmitEditing={handleSearchSubmit}
              returnKeyType="search"
              autoCorrect={false}
            />
          </View>
          <Button
            testID="my-communities-search-button"
            title="Buscar"
            variant="secondary"
            leftIcon={<Search size={15} color={colors.textMain} />}
            onPress={handleSearchSubmit}
          />
        </View>
      </View>

      {/* Content */}
      {loading && !refreshing ? (
        <View style={[styles.centered, { paddingVertical: spacing['2xl'], gap: spacing.sm }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Carregando comunidades...</Text>
        </View>
      ) : error ? (
        <Card
          variant="secondary"
          accessibilityRole="alert"
          style={[
            styles.centered,
            {
              borderColor: colors.dangerBorder,
              backgroundColor: colors.dangerLight,
              gap: spacing.md,
            },
          ]}
        >
          <AlertCircle size={26} color={colors.danger} />
          <Text variant="h3" color={colors.dangerText}>
            Erro ao carregar
          </Text>
          <Text variant="bodyMuted" color={colors.dangerText} style={styles.centeredText}>
            {error}
          </Text>
          <Button
            testID="my-communities-retry-button"
            title="Tentar novamente"
            variant="primary"
            onPress={() => {
              void fetchCommunities(activeSearch);
            }}
          />
        </Card>
      ) : communities.length === 0 ? (
        <Card variant="secondary" style={[styles.centered, { gap: spacing.md }]}>
          <Users size={32} color={colors.primary} />
          <Text variant="h3" style={styles.centeredText}>
            {activeSearch
              ? 'Nenhuma comunidade encontrada'
              : 'Você ainda não participa de comunidades'}
          </Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            {activeSearch
              ? 'Tente buscar com outro termo ou limpe o filtro.'
              : 'Explore comunidades públicas ou crie a sua para estudar junto com outros alunos.'}
          </Text>
          <View style={[styles.emptyActions, { gap: spacing.sm }]}>
            {activeSearch ? (
              <Button
                title="Limpar busca"
                variant="secondary"
                onPress={() => {
                  setSearchInput('');
                  setActiveSearch('');
                }}
              />
            ) : (
              <>
                <Button
                  title="Explorar comunidades"
                  variant="primary"
                  leftIcon={<Compass size={16} color={colors.textInverse} />}
                  onPress={() => router.push('/explore' as Href)}
                />
                <Button
                  title="Criar comunidade"
                  variant="secondary"
                  leftIcon={<Plus size={16} color={colors.textMain} />}
                  onPress={() => setCreateVisible(true)}
                />
              </>
            )}
          </View>
        </Card>
      ) : (
        <View style={{ gap: spacing.md }} testID="my-communities-list">
          {communities.map((community) => (
            <CommunityCard
              key={community.id}
              community={community}
              onPress={handleOpenCommunity}
            />
          ))}
        </View>
      )}

      <CreateCommunityModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        onCreated={handleCreated}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  flexOne: {
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});

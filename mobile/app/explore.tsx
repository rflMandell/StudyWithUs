import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  FilterX,
  Search,
} from 'lucide-react-native';
import type {
  Community,
  CommunityMembershipFilter,
  CommunityRankingFilter,
  CommunitySortOption,
  CommunityVisibilityFilter,
} from '@studywithus/shared/types';

import { CommunityCard } from '@/components/communities';
import { Button, Card, Input, ScreenContainer, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  joinCommunity,
  listCommunities,
  requestJoinCommunity,
} from '@/services/communityService';
import { useTheme } from '@/theme';

const PAGE_SIZE = 12;

const VISIBILITY_OPTIONS: ReadonlyArray<{
  value: CommunityVisibilityFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PUBLIC', label: 'Pública' },
  { value: 'PRIVATE', label: 'Privada' },
];

const MEMBERSHIP_OPTIONS: ReadonlyArray<{
  value: CommunityMembershipFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'JOINED', label: 'Participo' },
  { value: 'NOT_JOINED', label: 'Não participo' },
];

const RANKING_OPTIONS: ReadonlyArray<{
  value: CommunityRankingFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'ALL_TIME', label: 'Geral' },
];

const SORT_OPTIONS: ReadonlyArray<{
  value: CommunitySortOption;
  label: string;
}> = [
  { value: 'MOST_MEMBERS', label: 'Mais membros' },
  { value: 'RECENT', label: 'Recentes' },
  { value: 'NAME_ASC', label: 'Nome (A-Z)' },
];

interface FilterRowProps<T extends string> {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  selectedValue: T;
  onSelect: (value: T) => void;
  testIDPrefix: string;
}

function FilterRow<T extends string>({
  label,
  options,
  selectedValue,
  onSelect,
  testIDPrefix,
}: FilterRowProps<T>) {
  const { colors, radii, spacing } = useTheme();

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="caption">{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.xs }}
      >
        {options.map((opt) => {
          const selected = selectedValue === opt.value;
          return (
            <Pressable
              key={opt.value}
              testID={`${testIDPrefix}-${opt.value}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelect(opt.value)}
              style={[
                styles.chip,
                {
                  borderRadius: radii.pill,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected
                    ? colors.primaryLight
                    : colors.bgSecondary,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 2,
                },
              ]}
            >
              <Text
                variant="caption"
                color={selected ? colors.primary : colors.textMain}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function ExploreScreen() {
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<CommunityVisibilityFilter>('ALL');
  const [membership, setMembership] = useState<CommunityMembershipFilter>('ALL');
  const [rankingType, setRankingType] = useState<CommunityRankingFilter>('ALL');
  const [sort, setSort] = useState<CommunitySortOption>('MOST_MEMBERS');
  const [page, setPage] = useState(0);

  const [communities, setCommunities] = useState<Community[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [requestedIds, setRequestedIds] = useState<Set<string>>(() => new Set());

  const hasActiveFilters =
    search.length > 0 ||
    visibility !== 'ALL' ||
    membership !== 'ALL' ||
    rankingType !== 'ALL' ||
    sort !== 'MOST_MEMBERS';

  const loadCommunities = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await listCommunities(
        {
          search: search || undefined,
          visibility,
          membership,
          rankingType,
          sort,
        },
        page,
        PAGE_SIZE,
      );
      setCommunities(response.content);
      setTotalPages(Math.max(1, response.totalPages || 1));
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível carregar as comunidades. Tente novamente.',
      );
      setError(extracted.message);
    } finally {
      setLoading(false);
    }
  }, [search, visibility, membership, rankingType, sort, page]);

  useEffect(() => {
    void loadCommunities();
  }, [loadCommunities]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/communities' as Href);
    }
  };

  const handleSearchSubmit = () => {
    setPage(0);
    setSearch(searchInput.trim());
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setSearch('');
    setVisibility('ALL');
    setMembership('ALL');
    setRankingType('ALL');
    setSort('MOST_MEMBERS');
    setPage(0);
  };

  const handleJoin = async (community: Community) => {
    if (busyId) {
      return;
    }
    setBusyId(community.id);
    setActionError(null);

    try {
      await joinCommunity(community.id);
      setCommunities((prev) =>
        prev.map((item) =>
          item.id === community.id
            ? {
                ...item,
                currentUserRole: 'MEMBER',
                membersCount: item.membersCount + 1,
              }
            : item,
        ),
      );
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível entrar na comunidade.',
      );
      setActionError(extracted.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestJoin = async (community: Community) => {
    if (busyId) {
      return;
    }
    setBusyId(community.id);
    setActionError(null);

    try {
      await requestJoinCommunity(community.id);
      setRequestedIds((prev) => {
        const next = new Set(prev);
        next.add(community.id);
        return next;
      });
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível solicitar entrada na comunidade.',
      );
      setActionError(extracted.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={styles.header}>
        <Button
          testID="explore-back-button"
          title="Voltar"
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft size={16} color={colors.primary} />}
          onPress={handleBack}
        />
        <Text variant="h3" style={styles.headerTitle}>
          Explorar
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Search */}
      <View style={[styles.searchRow, { gap: spacing.sm }]}>
        <View style={styles.flexOne}>
          <Input
            testID="explore-search-input"
            placeholder="Buscar comunidades por nome..."
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            autoCorrect={false}
          />
        </View>
        <Button
          testID="explore-search-button"
          title="Buscar"
          variant="primary"
          leftIcon={<Search size={15} color={colors.textInverse} />}
          onPress={handleSearchSubmit}
        />
      </View>

      {/* Filters */}
      <Card variant="secondary" style={{ gap: spacing.md }}>
        <FilterRow
          label="Visibilidade"
          options={VISIBILITY_OPTIONS}
          selectedValue={visibility}
          onSelect={(value) => {
            setVisibility(value);
            setPage(0);
          }}
          testIDPrefix="filter-visibility"
        />

        <FilterRow
          label="Participação"
          options={MEMBERSHIP_OPTIONS}
          selectedValue={membership}
          onSelect={(value) => {
            setMembership(value);
            setPage(0);
          }}
          testIDPrefix="filter-membership"
        />

        <FilterRow
          label="Ranking"
          options={RANKING_OPTIONS}
          selectedValue={rankingType}
          onSelect={(value) => {
            setRankingType(value);
            setPage(0);
          }}
          testIDPrefix="filter-ranking"
        />

        <FilterRow
          label="Ordenação"
          options={SORT_OPTIONS}
          selectedValue={sort}
          onSelect={(value) => {
            setSort(value);
            setPage(0);
          }}
          testIDPrefix="filter-sort"
        />

        {hasActiveFilters ? (
          <Button
            testID="clear-filters-button"
            title="Limpar filtros"
            variant="ghost"
            size="sm"
            leftIcon={<FilterX size={14} color={colors.primary} />}
            onPress={handleClearFilters}
          />
        ) : null}
      </Card>

      {actionError ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBox,
            {
              backgroundColor: colors.dangerLight,
              borderColor: colors.dangerBorder,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text variant="caption" color={colors.dangerText}>
            {actionError}
          </Text>
        </View>
      ) : null}

      {/* List */}
      {loading ? (
        <View style={[styles.centered, { paddingVertical: spacing['2xl'], gap: spacing.sm }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Buscando comunidades...</Text>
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
          <Text variant="bodyMuted" color={colors.dangerText} style={styles.centeredText}>
            {error}
          </Text>
          <Button
            testID="explore-retry-button"
            title="Tentar novamente"
            variant="primary"
            onPress={() => {
              void loadCommunities();
            }}
          />
        </Card>
      ) : communities.length === 0 ? (
        <Card variant="secondary" style={[styles.centered, { gap: spacing.sm }]}>
          <Compass size={28} color={colors.textMuted} />
          <Text variant="h3" style={styles.centeredText}>
            Nenhuma comunidade encontrada
          </Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            Tente ajustar a busca ou limpar os filtros aplicados.
          </Text>
          {hasActiveFilters ? (
            <Button
              title="Limpar filtros"
              variant="secondary"
              onPress={handleClearFilters}
            />
          ) : null}
        </Card>
      ) : (
        <View style={{ gap: spacing.md }} testID="explore-communities-list">
          {communities.map((community) => (
            <CommunityCard
              key={community.id}
              community={community}
              joining={busyId === community.id}
              requestSent={requestedIds.has(community.id)}
              onPress={(item) =>
                router.push(`/communities/${encodeURIComponent(item.id)}` as Href)
              }
              onJoin={(item) => {
                void handleJoin(item);
              }}
              onRequestJoin={(item) => {
                void handleRequestJoin(item);
              }}
            />
          ))}
        </View>
      )}

      {/* Pagination */}
      {!loading && !error && communities.length > 0 ? (
        <View style={styles.paginationRow} testID="explore-pagination">
          <Button
            testID="pagination-prev-button"
            title="Anterior"
            variant="secondary"
            size="sm"
            disabled={page === 0}
            leftIcon={<ChevronLeft size={14} color={colors.textMain} />}
            onPress={() => setPage((prev) => Math.max(0, prev - 1))}
          />
          <Text variant="caption" testID="pagination-indicator">
            Página {page + 1} de {totalPages}
          </Text>
          <Button
            testID="pagination-next-button"
            title="Próxima"
            variant="secondary"
            size="sm"
            disabled={page + 1 >= totalPages}
            leftIcon={<ChevronRight size={14} color={colors.textMain} />}
            onPress={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
          />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 72,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexOne: {
    flex: 1,
  },
  chip: {
    borderWidth: 1,
  },
  errorBox: {
    borderWidth: 1,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
});

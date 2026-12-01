import React, { useCallback, useEffect, useState } from 'react';
import { Compass, RotateCcw, Search } from 'lucide-react';
import {
  Community,
  CommunityMembershipFilter,
  CommunityRankingFilter,
  CommunitySortOption,
  CommunityVisibilityFilter,
} from '../types/community';
import { communityService } from '../services/communityService';
import { AppShell } from '../components/AppShell';
import { UserSearchBar } from '../components/UserSearchBar';
import { AlertError } from '../components/AlertError';
import { CommunityCard } from '../components/CommunityCard';

const PAGE_SIZE = 12;

export const ExploreCommunitiesPage: React.FC = () => {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [visibility, setVisibility] = useState<CommunityVisibilityFilter>('ALL');
  const [membership, setMembership] = useState<CommunityMembershipFilter>('ALL');
  const [rankingType, setRankingType] = useState<CommunityRankingFilter>('ALL');
  const [sort, setSort] = useState<CommunitySortOption>('RECENT');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [requestedIds, setRequestedIds] = useState<Record<string, boolean>>({});

  const loadCommunities = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await communityService.listCommunities({
        search: appliedSearch || undefined,
        visibility,
        membership,
        rankingType,
        sort,
        page,
        size: PAGE_SIZE,
      });
      setCommunities(data.content);
      setTotalPages(data.totalPages);
      setHasNext(data.hasNext);
    } catch (err: any) {
      setError('Não foi possível carregar as comunidades.');
    } finally {
      setIsLoading(false);
    }
  }, [appliedSearch, visibility, membership, rankingType, sort, page]);

  useEffect(() => {
    loadCommunities();
  }, [loadCommunities]);

  const hasActiveFilters =
    appliedSearch !== '' ||
    searchInput !== '' ||
    visibility !== 'ALL' ||
    membership !== 'ALL' ||
    rankingType !== 'ALL' ||
    sort !== 'RECENT';

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setVisibility('ALL');
    setMembership('ALL');
    setRankingType('ALL');
    setSort('RECENT');
    setPage(0);
  };

  const handleJoin = async (communityId: string) => {
    setJoiningId(communityId);
    try {
      await communityService.joinCommunity(communityId);
      await loadCommunities();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.code || 'Erro ao entrar na comunidade.';
      alert(msg);
    } finally {
      setJoiningId(null);
    }
  };

  const handleRequestJoin = async (communityId: string) => {
    setRequestingId(communityId);
    try {
      await communityService.requestJoin(communityId);
      setRequestedIds((prev) => ({ ...prev, [communityId]: true }));
    } catch (err: any) {
      const msg =
        err.response?.data?.message || err.response?.data?.code || 'Erro ao solicitar entrada na comunidade.';
      alert(msg);
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <AppShell rightSidebar={<div className="widget-stack"><UserSearchBar /></div>}>
      <div className="container">
        <div style={{ marginBottom: '1.75rem' }}>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Compass size={26} color="var(--primary)" />
            <span>Explorar Comunidades</span>
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Descubra grupos de estudo públicos e privados em todo o StudyWithUs.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '0.85rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="form-control"
              style={{ paddingLeft: '2.5rem' }}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar comunidade por nome ou descrição..."
              aria-label="Buscar comunidades"
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: 'auto', padding: '0.65rem 1.25rem' }}>
            Buscar
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            alignItems: 'flex-end',
            marginBottom: '1.75rem',
          }}
        >
          <div style={{ minWidth: '150px', flex: '1 1 150px' }}>
            <label
              htmlFor="filter-visibility"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-muted)' }}
            >
              Visibilidade
            </label>
            <select
              id="filter-visibility"
              className="form-control"
              value={visibility}
              onChange={(e) => {
                setVisibility(e.target.value as CommunityVisibilityFilter);
                setPage(0);
              }}
            >
              <option value="ALL">Todas</option>
              <option value="PUBLIC">Públicas</option>
              <option value="PRIVATE">Privadas</option>
            </select>
          </div>

          <div style={{ minWidth: '160px', flex: '1 1 160px' }}>
            <label
              htmlFor="filter-membership"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-muted)' }}
            >
              Participação
            </label>
            <select
              id="filter-membership"
              className="form-control"
              value={membership}
              onChange={(e) => {
                setMembership(e.target.value as CommunityMembershipFilter);
                setPage(0);
              }}
            >
              <option value="ALL">Todas</option>
              <option value="NOT_JOINED">Não participo</option>
              <option value="JOINED">Já participo</option>
            </select>
          </div>

          <div style={{ minWidth: '150px', flex: '1 1 150px' }}>
            <label
              htmlFor="filter-ranking"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-muted)' }}
            >
              Ranking
            </label>
            <select
              id="filter-ranking"
              className="form-control"
              value={rankingType}
              onChange={(e) => {
                setRankingType(e.target.value as CommunityRankingFilter);
                setPage(0);
              }}
            >
              <option value="ALL">Todos</option>
              <option value="WEEKLY">Semanal</option>
              <option value="MONTHLY">Mensal</option>
              <option value="ALL_TIME">Geral</option>
            </select>
          </div>

          <div style={{ minWidth: '170px', flex: '1 1 170px' }}>
            <label
              htmlFor="filter-sort"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-muted)' }}
            >
              Ordenação
            </label>
            <select
              id="filter-sort"
              className="form-control"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as CommunitySortOption);
                setPage(0);
              }}
            >
              <option value="RECENT">Mais recentes</option>
              <option value="MOST_MEMBERS">Mais membros</option>
              <option value="NAME_ASC">Nome (A-Z)</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="btn btn-secondary"
              style={{ width: 'auto', gap: '0.35rem', padding: '0.6rem 1rem' }}
            >
              <RotateCcw size={15} />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>

        <AlertError message={error} />

        {isLoading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>
            Carregando comunidades...
          </p>
        ) : communities.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
            <Compass size={48} style={{ margin: '0 auto 1rem', color: 'var(--text-muted)' }} />
            <h3>Nenhuma comunidade encontrada</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Tente ajustar os filtros ou buscar por outro termo.
            </p>
          </div>
        ) : (
          <>
            <div className="grid-cards">
              {communities.map((comm) => (
                <CommunityCard
                  key={comm.id}
                  community={comm}
                  onJoin={handleJoin}
                  isJoining={joiningId === comm.id}
                  onRequestJoin={handleRequestJoin}
                  isRequestingJoin={requestingId === comm.id}
                  hasRequestedJoin={Boolean(requestedIds[comm.id])}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '1rem',
                  marginTop: '2rem',
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: 'auto' }}
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </button>
                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  Página {page + 1} de {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: 'auto' }}
                  disabled={!hasNext && page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
};

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Plus, Search, Compass } from 'lucide-react';
import { Community } from '../types/community';
import { communityService } from '../services/communityService';
import { AppShell } from '../components/AppShell';
import { UserSearchBar } from '../components/UserSearchBar';
import { CreateCommunityModal } from '../components/CreateCommunityModal';
import { AlertError } from '../components/AlertError';
import { CommunityCard } from '../components/CommunityCard';

export const CommunitiesPage: React.FC = () => {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const loadCommunities = async (searchQuery?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await communityService.listMyCommunitiesPage(searchQuery);
      setCommunities(data.content);
    } catch (err: any) {
      setError('Não foi possível carregar as comunidades.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCommunities();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadCommunities(search);
  };

  const handleJoin = async (communityId: string) => {
    setJoiningId(communityId);
    try {
      await communityService.joinCommunity(communityId);
      await loadCommunities(search);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.code || 'Erro ao entrar na comunidade.';
      alert(msg);
    } finally {
      setJoiningId(null);
    }
  };

  const handleCommunityCreated = (newCommunity: Community) => {
    setIsModalOpen(false);
    setCommunities((prev) => [newCommunity, ...prev]);
  };

  return (
    <AppShell rightSidebar={<div className="widget-stack"><UserSearchBar /></div>}>
      <div className="container">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '2rem',
          }}
        >
          <div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: 700 }}>Comunidades Acadêmicas</h1>
            <p style={{ color: 'var(--text-muted)' }}>
              Estude junto, compartilhe check-ins e evolua em grupo.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link
              to="/explore"
              className="btn btn-secondary"
              style={{ width: 'auto', gap: '0.4rem', padding: '0.65rem 1.25rem' }}
            >
              <Compass size={18} />
              <span>Explorar novas comunidades</span>
            </Link>

            <button
              onClick={() => setIsModalOpen(true)}
              className="btn btn-primary"
              style={{ width: 'auto', gap: '0.4rem', padding: '0.65rem 1.25rem' }}
            >
              <Plus size={18} />
              <span>Criar Comunidade</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.75rem' }}>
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nas suas comunidades..."
            />
          </div>
          <button type="submit" className="btn btn-secondary" style={{ width: 'auto' }}>
            Buscar
          </button>
        </form>

        <AlertError message={error} />

        {isLoading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>
            Carregando comunidades...
          </p>
        ) : communities.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
            <Users size={48} style={{ margin: '0 auto 1rem', color: 'var(--text-muted)' }} />
            <h3>Nenhuma comunidade encontrada</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Você ainda não participa de nenhuma comunidade com esse filtro. Explore novas comunidades ou crie a sua!
            </p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
                marginTop: '1.25rem',
              }}
            >
              <Link
                to="/explore"
                className="btn btn-secondary"
                style={{ width: 'auto', gap: '0.4rem', padding: '0.65rem 1.25rem' }}
              >
                <Compass size={18} />
                <span>Explorar novas comunidades</span>
              </Link>
              <button
                onClick={() => setIsModalOpen(true)}
                className="btn btn-primary"
                style={{ width: 'auto', padding: '0.65rem 1.25rem' }}
              >
                Criar primeira comunidade
              </button>
            </div>
          </div>
        ) : (
          <div className="grid-cards">
            {communities.map((comm) => (
              <CommunityCard
                key={comm.id}
                community={comm}
                onJoin={handleJoin}
                isJoining={joiningId === comm.id}
              />
            ))}
          </div>
        )}

        <CreateCommunityModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handleCommunityCreated}
        />
      </div>
    </AppShell>
  );
};

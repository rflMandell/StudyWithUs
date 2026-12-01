import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, Lock, Search, Users } from 'lucide-react';
import { userService } from '../services/userService';
import { communityService } from '../services/communityService';
import { UserSearchItem } from '../types/auth';
import { Community } from '../types/community';
import { useAuth } from '../hooks/useAuth';

export const UserSearchBar: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [userResults, setUserResults] = useState<UserSearchItem[]>([]);
  const [communityResults, setCommunityResults] = useState<Community[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setUserResults([]);
      setCommunityResults([]);
      setIsLoading(false);
      setIsOpen(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setIsOpen(true);

    const timer = setTimeout(async () => {
      try {
        const [usersRes, communitiesRes] = await Promise.allSettled([
          userService.searchUsers(trimmed),
          communityService.listCommunities({ search: trimmed, page: 0, size: 5 }),
        ]);

        if (!cancelled) {
          setUserResults(
            usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []
          );
          setCommunityResults(
            communitiesRes.status === 'fulfilled' && Array.isArray(communitiesRes.value?.content)
              ? communitiesRes.value.content
              : []
          );
        }
      } catch (err) {
        if (!cancelled) {
          setUserResults([]);
          setCommunityResults([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const resetSearch = () => {
    setIsOpen(false);
    setQuery('');
    setUserResults([]);
    setCommunityResults([]);
  };

  const handleSelectUser = (item: UserSearchItem) => {
    resetSearch();
    const targetPath = item.id === user?.id ? '/profile' : `/profile/${item.id}`;
    navigate(targetPath);
  };

  const handleSelectCommunity = (comm: Community) => {
    resetSearch();
    navigate(`/communities/${comm.id}`);
  };

  const hasResults = communityResults.length > 0 || userResults.length > 0;

  return (
    <div ref={containerRef} style={{ width: '100%', position: 'relative' }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search
          size={16}
          color="var(--text-muted)"
          style={{ position: 'absolute', left: '0.9rem', pointerEvents: 'none' }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (query.trim()) {
              setIsOpen(true);
            }
          }}
          placeholder="Buscar perfis ou comunidades..."
          aria-label="Buscar perfis ou comunidades"
          className="input"
          style={{
            width: '100%',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--bg-secondary)',
            padding: '0.6rem 0.95rem 0.6rem 2.4rem',
            fontSize: '0.875rem',
          }}
        />
      </div>

      {isOpen && query.trim() && (
        <div
          role="listbox"
          aria-label="Resultados da busca"
          className="search-dropdown"
          style={{
            position: 'absolute',
            top: 'calc(100% + 0.4rem)',
            left: 0,
            right: 0,
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius)',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50,
            maxHeight: '360px',
            overflowY: 'auto',
          }}
        >
          {isLoading ? (
            <div style={{ padding: '0.75rem 1rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Buscando...
            </div>
          ) : !hasResults ? (
            <div style={{ padding: '0.75rem 1rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Nenhum perfil ou comunidade encontrado.
            </div>
          ) : (
            <>
              {communityResults.length > 0 && (
                <div>
                  <div
                    style={{
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--text-muted)',
                      backgroundColor: 'var(--bg-secondary)',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    Comunidades
                  </div>
                  {communityResults.map((comm) => (
                    <button
                      key={`comm-${comm.id}`}
                      type="button"
                      role="option"
                      onClick={() => handleSelectCommunity(comm)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.6rem 0.85rem',
                        border: 'none',
                        borderBottom: '1px solid var(--border)',
                        background: 'transparent',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: 'var(--primary-light)',
                          color: 'var(--primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          flexShrink: 0,
                        }}
                      >
                        {comm.imageUrl ? (
                          <img
                            src={comm.imageUrl}
                            alt={comm.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <Users size={16} />
                        )}
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span
                            style={{
                              fontWeight: 600,
                              fontSize: '0.875rem',
                              color: 'var(--text-main)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {comm.name}
                          </span>
                          {comm.visibility === 'PRIVATE' ? (
                            <Lock size={12} color="var(--text-muted)" aria-label="Comunidade privada" />
                          ) : (
                            <Globe size={12} color="var(--text-muted)" aria-label="Comunidade pública" />
                          )}
                        </div>
                        <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
                          {comm.visibility === 'PUBLIC' ? 'Pública' : 'Privada'} • {comm.membersCount}{' '}
                          {comm.membersCount === 1 ? 'membro' : 'membros'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {userResults.length > 0 && (
                <div>
                  <div
                    style={{
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--text-muted)',
                      backgroundColor: 'var(--bg-secondary)',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    Perfis
                  </div>
                  {userResults.map((item) => (
                    <button
                      key={`user-${item.id}`}
                      type="button"
                      role="option"
                      onClick={() => handleSelectUser(item)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.6rem 0.85rem',
                        border: 'none',
                        borderBottom: '1px solid var(--border)',
                        background: 'transparent',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--primary-light)',
                          color: 'var(--primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          overflow: 'hidden',
                          flexShrink: 0,
                        }}
                      >
                        {item.avatarUrl ? (
                          <img
                            src={item.avatarUrl}
                            alt={item.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          item.name.charAt(0).toUpperCase()
                        )}
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span
                            style={{
                              fontWeight: 600,
                              fontSize: '0.875rem',
                              color: 'var(--text-main)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.name}
                          </span>
                          {item.isPrivate && <Lock size={12} color="var(--text-muted)" aria-label="Perfil privado" />}
                        </div>
                        <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>@{item.username}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

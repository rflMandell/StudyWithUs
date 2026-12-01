import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Newspaper, Users, Clock, Award, Image, RefreshCw, ChevronDown, Plus, ArrowUp } from 'lucide-react';
import { FeedItem, FeedResponse } from '../types/feed';
import { Community } from '../types/community';
import { feedService } from '../services/feedService';
import { communityService } from '../services/communityService';
import { realtimeService } from '../services/realtimeService';
import { useAuth } from '../hooks/useAuth';
import { CommentSection } from './CommentSection';
import { FeedPostComposer } from './FeedPostComposer';
import { getAvatarBorderStyle } from '../utils/levelCosmetics';

interface ActivityFeedProps {
  refreshKey?: number;
  onPostCreated?: () => Promise<void> | void;
  pollIntervalMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 30_000;
const STAGGER_DELAYS = ['0ms', '40ms', '70ms', '95ms'] as const;

export const ActivityFeed: React.FC<ActivityFeedProps> = ({
  refreshKey = 0,
  onPostCreated,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [myCommunities, setMyCommunities] = useState<Community[]>([]);
  const [activeFeed, setActiveFeed] = useState<'for-you' | string>('for-you');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasNewPosts, setHasNewPosts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemsRef = useRef<FeedItem[]>([]);
  const isLoadingRef = useRef<boolean>(true);
  itemsRef.current = items;
  isLoadingRef.current = isLoading;

  const fetchFeedPage = useCallback(
    async (feedTarget: 'for-you' | string, cursor: string | null, limit: number): Promise<FeedResponse> => {
      if (feedTarget === 'for-you') {
        return feedService.getFeed(cursor, limit);
      }
      return feedService.getCommunityFeed(feedTarget, cursor, limit);
    },
    []
  );

  const loadInitialFeed = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setHasNewPosts(false);
    try {
      const response = await fetchFeedPage(activeFeed, null, 10);
      setItems(response.content);
      setNextCursor(response.nextCursor || null);
      setHasMore(response.hasMore);
    } catch (err: any) {
      console.error('Erro ao carregar feed:', err);
      setError('Não foi possível carregar o feed de atividades no momento.');
    } finally {
      setIsLoading(false);
    }
  }, [activeFeed, fetchFeedPage]);

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const response = await fetchFeedPage(activeFeed, nextCursor, 10);
      setItems((prev) => [...prev, ...response.content]);
      setNextCursor(response.nextCursor || null);
      setHasMore(response.hasMore);
    } catch (err: any) {
      console.error('Erro ao carregar mais itens:', err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    communityService
      .listMyCommunities()
      .then((communities) => {
        if (isMounted) {
          setMyCommunities(communities);
        }
      })
      .catch(() => {
        // Keep For you feed usable even if communities list fails to load
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    loadInitialFeed();
  }, [loadInitialFeed, refreshKey]);

  // Listen for realtime new posts
  useEffect(() => {
    const unsubscribe = realtimeService.subscribe((notification) => {
      if (notification.type !== 'NEW_CHECKIN') return;
      const actorId = notification.data?.actorId || notification.data?.userId;
      if (actorId && user?.id && actorId === user.id) return;

      if (activeFeed === 'for-you' || notification.communityId === activeFeed) {
        setHasNewPosts(true);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [activeFeed, user?.id]);

  // Periodic check for new posts
  useEffect(() => {
    if (pollIntervalMs <= 0) return;

    const intervalId = setInterval(async () => {
      if (isLoadingRef.current) return;
      try {
        const latest = await fetchFeedPage(activeFeed, null, 1);
        const latestTopId = latest.content[0]?.id;
        const currentTopId = itemsRef.current[0]?.id;
        if (latestTopId && latestTopId !== currentTopId) {
          setHasNewPosts(true);
        }
      } catch {
        // Silent background check failure
      }
    }, pollIntervalMs);

    return () => clearInterval(intervalId);
  }, [activeFeed, fetchFeedPage, pollIntervalMs]);

  const handleComposerPostCreated = async () => {
    await loadInitialFeed();
    if (onPostCreated) {
      await onPostCreated();
    }
  };

  const visibleCommunities = myCommunities.slice(0, 2);
  const hasMoreCommunities = myCommunities.length > 2;
  const activeCommunity = myCommunities.find((c) => c.id === activeFeed) || null;

  return (
    <div className="feed-shell">
      {/* Sticky translucent top bar */}
      <div className="feed-tabs-bar">
        <div className="feed-tabs-header">
          <h2
            style={{
              fontSize: '1.15rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: 'var(--text-main)',
            }}
          >
            <Newspaper size={19} color="var(--primary)" />
            Feed de Atividades
          </h2>
          <button
            type="button"
            onClick={loadInitialFeed}
            disabled={isLoading}
            className="btn btn-ghost"
            style={{
              fontSize: '0.84rem',
              gap: '0.35rem',
            }}
            title="Atualizar feed"
          >
            <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
            <span>Atualizar</span>
          </button>
        </div>

        {/* Subfeed selector list */}
        <div role="tablist" aria-label="Subfeeds" className="feed-tabs-list">
          <button
            type="button"
            role="tab"
            aria-selected={activeFeed === 'for-you'}
            onClick={() => setActiveFeed('for-you')}
            className={activeFeed === 'for-you' ? 'feed-tab feed-tab--active' : 'feed-tab'}
          >
            For you
          </button>

          {visibleCommunities.map((community) => {
            const isSelected = activeFeed === community.id;
            return (
              <button
                key={community.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveFeed(community.id)}
                className={isSelected ? 'feed-tab feed-tab--active' : 'feed-tab'}
              >
                <Users size={13} />
                <span>{community.name}</span>
              </button>
            );
          })}

          {hasMoreCommunities && (
            <Link
              to="/communities"
              aria-label="Ver todas as comunidades"
              title="Ver todas as comunidades"
              className="feed-tab-plus"
            >
              <Plus size={16} />
            </Link>
          )}
        </div>
      </div>

      {/* Inline post composer directly below feed-tabs-bar (non-sticky) */}
      <FeedPostComposer
        communityId={activeCommunity?.id ?? null}
        communityName={activeCommunity?.name ?? null}
        onCreated={handleComposerPostCreated}
      />

      {/* Sticky new posts banner */}
      {hasNewPosts && (
        <div
          data-testid="new-posts-banner"
          style={{
            position: 'sticky',
            top: '5.5rem',
            zIndex: 20,
            display: 'flex',
            justifyContent: 'center',
            marginBottom: '1rem',
          }}
        >
          <button
            type="button"
            onClick={loadInitialFeed}
            className="btn btn-primary"
            style={{
              width: 'auto',
              padding: '0.5rem 1.15rem',
              fontSize: '0.85rem',
              gap: '0.45rem',
            }}
          >
            <ArrowUp size={15} />
            <span>Você possui novos posts! Atualizar feed</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '2.5rem 0' }}>
          Carregando atividades...
        </p>
      ) : error ? (
        <div className="alert-error" role="alert" style={{ justifyContent: 'center', textAlign: 'center' }}>
          <span>{error}</span>
        </div>
      ) : items.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '2.5rem 1.25rem',
          }}
        >
          <p style={{ color: 'var(--text-main)', fontSize: '0.98rem', fontWeight: 600, marginBottom: '0.5rem' }}>
            Nenhuma atividade recente encontrada.
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginBottom: '1.25rem' }}>
            Participe de comunidades ou siga outros usuários para acompanhar os estudos no seu feed!
          </p>
          <Link
            to="/communities"
            className="btn btn-primary"
            style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem' }}
          >
            <Users size={16} />
            Explorar Comunidades
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {items.map((item, idx) => (
            <div
              key={item.id}
              data-testid={`feed-post-${item.id}`}
              onClick={() => navigate(`/posts/${item.id}`)}
              className={`post-card ${idx < 4 ? 'post-card--animated' : ''}`}
              style={idx < 4 ? { animationDelay: STAGGER_DELAYS[idx] } : undefined}
            >
              {/* Header: Author + Community */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginBottom: '0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--primary-light)',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 700,
                      fontSize: '0.95rem',
                      overflow: 'hidden',
                      border: getAvatarBorderStyle(item.authorAvatarBorder),
                      flexShrink: 0,
                    }}
                  >
                    {item.authorAvatarUrl ? (
                      <img
                        src={item.authorAvatarUrl}
                        alt={item.authorName || 'Avatar'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      (item.authorName || item.authorUsername || 'U').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <Link
                        to={`/profile/${item.userId}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 700,
                          fontSize: '0.95rem',
                          color: 'var(--text-main)',
                          textDecoration: 'none',
                        }}
                      >
                        {item.authorName || 'Estudante'}
                      </Link>
                      {item.authorLevel != null && (
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            backgroundColor: 'var(--primary-light)',
                            color: 'var(--primary)',
                            padding: '0.12rem 0.48rem',
                            borderRadius: 'var(--radius-pill)',
                          }}
                        >
                          Nv. {item.authorLevel}
                        </span>
                      )}
                      {item.authorTitle && (
                        <span style={{ fontSize: '0.76rem', color: 'var(--lilac)', fontWeight: 600 }}>
                          {item.authorTitle}
                        </span>
                      )}
                      {item.authorUsername && (
                        <Link
                          to={`/profile/${item.userId}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textDecoration: 'none' }}
                        >
                          @{item.authorUsername}
                        </Link>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        flexWrap: 'wrap',
                        marginTop: '0.2rem',
                      }}
                    >
                      {item.communityId && (
                        <>
                          <Link
                            to={`/communities/${item.communityId}`}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              backgroundColor: 'var(--bg-secondary)',
                              border: '1px solid var(--border)',
                              color: 'var(--text-muted)',
                              padding: '0.1rem 0.5rem',
                              borderRadius: 'var(--radius-pill)',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <Users size={11} />
                            {item.communityName || 'Comunidade'}
                          </Link>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>•</span>
                        </>
                      )}
                      <Link
                        to={`/posts/${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        title="Abrir publicação"
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          textDecoration: 'none',
                        }}
                      >
                        <Clock size={11} />
                        {new Date(item.createdAt).toLocaleString()}
                      </Link>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>•</span>
                      <Link
                        to={`/posts/${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--primary)',
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        Ver post
                      </Link>
                    </div>
                  </div>
                </div>

                {item.countsAsCheckin !== false && (
                  <div
                    className="tabular-nums"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      color: 'var(--success)',
                      backgroundColor: 'var(--success-light)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '0.22rem 0.55rem',
                      borderRadius: 'var(--radius-pill)',
                      flexShrink: 0,
                    }}
                  >
                    <Award size={13} />
                    <span>+10 pts</span>
                  </div>
                )}
              </div>

              {/* Caption */}
              {item.caption && (
                <p
                  style={{
                    fontSize: '0.95rem',
                    color: 'var(--text-main)',
                    lineHeight: 1.55,
                    marginBottom:
                      (item.mediaUrls && item.mediaUrls.length > 0) ||
                      (item.mediaKeys && item.mediaKeys.length > 0)
                        ? '0.75rem'
                        : 0,
                    whiteSpace: 'pre-line',
                  }}
                >
                  {item.caption}
                </p>
              )}

              {/* Media preview */}
              {item.mediaUrls && item.mediaUrls.length > 0 ? (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                  {item.mediaUrls.map((url, mediaIdx) => (
                    <img
                      key={mediaIdx}
                      src={url}
                      alt={`Foto do check-in ${mediaIdx + 1}`}
                      style={{
                        maxHeight: '340px',
                        maxWidth: '100%',
                        borderRadius: 'var(--radius)',
                        border: '1px solid var(--border)',
                        objectFit: 'cover',
                      }}
                    />
                  ))}
                </div>
              ) : (
                item.mediaKeys &&
                item.mediaKeys.length > 0 && (
                  <div
                    style={{
                      marginTop: '0.5rem',
                      padding: '0.55rem 0.8rem',
                      backgroundColor: 'var(--bg-secondary)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      fontSize: '0.8rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Image size={16} />
                    <span>{item.mediaKeys.length} anexo(s) incluído(s)</span>
                  </div>
                )
              )}

              <div onClick={(e) => e.stopPropagation()}>
                <CommentSection
                  checkinId={item.id}
                  initialCommentsCount={item.commentsCount || 0}
                  initialLikesCount={item.likesCount || 0}
                  initialLikedByCurrentUser={Boolean(item.likedByCurrentUser)}
                  isMember={true}
                  currentUserId={user?.id}
                />
              </div>
            </div>
          ))}

          {/* Load more button */}
          {hasMore && (
            <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="btn btn-secondary"
                style={{
                  width: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.9rem',
                }}
              >
                <ChevronDown size={16} />
                {isLoadingMore ? 'Carregando mais...' : 'Carregar mais atividades'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

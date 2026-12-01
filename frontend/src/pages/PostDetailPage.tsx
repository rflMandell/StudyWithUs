import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Clock, Image, Trash2 } from 'lucide-react';
import { Checkin } from '../types/checkin';
import { Community } from '../types/community';
import { checkinService } from '../services/checkinService';
import { communityService } from '../services/communityService';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/AppShell';
import { UserSearchBar } from '../components/UserSearchBar';
import { AlertError } from '../components/AlertError';
import { CommentSection } from '../components/CommentSection';
import { CommunityMiniProfile } from '../components/CommunityMiniProfile';
import { getAvatarBorderStyle } from '../utils/levelCosmetics';

export const PostDetailPage: React.FC = () => {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();

  const [post, setPost] = useState<Checkin | null>(null);
  const [fallbackCommunity, setFallbackCommunity] = useState<Community | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  useEffect(() => {
    if (!postId) {
      setError('Publicação não encontrada.');
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);
    setPost(null);
    setFallbackCommunity(null);

    checkinService
      .getCheckinDetails(postId)
      .then(async (data) => {
        if (!isMounted) return;
        setPost(data);

        if (data.communityId && !data.communityName) {
          try {
            const community = await communityService.getCommunityDetails(data.communityId);
            if (isMounted) {
              setFallbackCommunity(community);
            }
          } catch {
            // Keep post visible even if community fallback fails
          }
        }
      })
      .catch((err: any) => {
        if (!isMounted) return;
        const status = err?.response?.status;
        if (status === 403) {
          setError('Você não tem permissão para visualizar esta publicação. Ela pertence a uma comunidade privada.');
        } else if (status === 404) {
          setError('Publicação não encontrada. Ela pode ter sido removida.');
        } else {
          setError(
            err?.response?.data?.message ||
              'Não foi possível carregar a publicação no momento.'
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [postId]);

  const handleDelete = async () => {
    if (!post || isDeleting) return;
    if (!confirm('Deseja realmente excluir esta publicação?')) return;

    setIsDeleting(true);
    try {
      await checkinService.deleteCheckin(post.id);
      await refreshUser?.();
      handleGoBack();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao excluir a publicação.');
      setIsDeleting(false);
    }
  };

  const communityName = post?.communityName ?? fallbackCommunity?.name ?? null;
  const communityDescription = post?.communityDescription ?? fallbackCommunity?.description ?? null;
  const communityImageUrl = post?.communityImageUrl ?? fallbackCommunity?.imageUrl ?? null;
  const communityVisibility = post?.communityVisibility ?? fallbackCommunity?.visibility ?? null;
  const communityMembersCount = post?.communityMembersCount ?? fallbackCommunity?.membersCount ?? null;
  const canDelete = Boolean(post && user?.id && user.id === post.userId);

  return (
    <AppShell rightSidebar={<div className="widget-stack"><UserSearchBar /></div>}>
      <div className="container" style={{ maxWidth: '760px' }}>
        <button
          type="button"
          onClick={handleGoBack}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: 'none',
            border: 'none',
            padding: 0,
            color: 'var(--text-muted)',
            marginBottom: '1.25rem',
            fontSize: '0.9rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={16} />
          <span>Voltar</span>
        </button>

        <AlertError message={error} />

        {isLoading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>Carregando publicação...</p>
          </div>
        ) : post ? (
          <div>
            {post.communityId && (
              <CommunityMiniProfile
                communityId={post.communityId}
                name={communityName || 'Comunidade'}
                description={communityDescription}
                imageUrl={communityImageUrl}
                visibility={communityVisibility}
                membersCount={communityMembersCount}
              />
            )}

            <article className="card" style={{ padding: '1.5rem' }}>
              {/* Post Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <Link
                    to={`/profile/${post.userId}`}
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--primary-light)',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '1rem',
                      overflow: 'hidden',
                      border: getAvatarBorderStyle(post.authorAvatarBorder ?? undefined),
                      flexShrink: 0,
                      textDecoration: 'none',
                    }}
                  >
                    {post.authorAvatarUrl ? (
                      <img
                        src={post.authorAvatarUrl}
                        alt={post.authorName || 'Avatar'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      (post.authorName || post.authorUsername || 'E').charAt(0).toUpperCase()
                    )}
                  </Link>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <Link
                        to={`/profile/${post.userId}`}
                        style={{
                          fontWeight: 700,
                          fontSize: '1rem',
                          color: 'var(--text-main)',
                          textDecoration: 'none',
                        }}
                      >
                        {post.authorName || 'Estudante'}
                      </Link>

                      {post.authorLevel != null && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor: 'var(--primary-light)',
                            color: 'var(--primary)',
                            padding: '0.12rem 0.5rem',
                            borderRadius: '9999px',
                          }}
                        >
                          Nv. {post.authorLevel}
                        </span>
                      )}

                      {post.authorTitle && (
                        <span style={{ fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 500 }}>
                          {post.authorTitle}
                        </span>
                      )}

                      {post.authorUsername && (
                        <Link
                          to={`/profile/${post.userId}`}
                          style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textDecoration: 'none' }}
                        >
                          @{post.authorUsername}
                        </Link>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                        marginTop: '0.2rem',
                      }}
                    >
                      <Clock size={12} />
                      <span>{new Date(post.createdAt).toLocaleString('pt-BR')}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                  {post.countsAsCheckin !== false && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        color: 'var(--success)',
                        backgroundColor: 'var(--success-light)',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '0.2rem 0.55rem',
                        borderRadius: '9999px',
                      }}
                    >
                      <Award size={13} />
                      <span>+10 pts</span>
                    </div>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={isDeleting}
                      className="btn btn-secondary"
                      title="Excluir publicação"
                      aria-label="Excluir publicação"
                      style={{ padding: '0.35rem 0.55rem', width: 'auto', color: 'var(--danger)' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Caption */}
              {post.caption && (
                <p
                  style={{
                    fontSize: '1rem',
                    color: 'var(--text-main)',
                    lineHeight: 1.6,
                    marginBottom:
                      (post.mediaUrls && post.mediaUrls.length > 0) ||
                      (post.mediaKeys && post.mediaKeys.length > 0)
                        ? '1rem'
                        : '0.25rem',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {post.caption}
                </p>
              )}

              {/* Media Gallery */}
              {post.mediaUrls && post.mediaUrls.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                  {post.mediaUrls.map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`Foto da publicação ${idx + 1}`}
                      style={{
                        maxHeight: '520px',
                        width: '100%',
                        borderRadius: '10px',
                        border: '1px solid var(--border)',
                        objectFit: 'contain',
                        backgroundColor: 'var(--bg-main)',
                      }}
                    />
                  ))}
                </div>
              ) : (
                post.mediaKeys &&
                post.mediaKeys.length > 0 && (
                  <div
                    style={{
                      marginTop: '0.5rem',
                      padding: '0.6rem 0.85rem',
                      backgroundColor: 'var(--bg-main)',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      fontSize: '0.85rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Image size={16} />
                    <span>{post.mediaKeys.length} anexo(s) incluído(s)</span>
                  </div>
                )
              )}

              {/* Likes & Comments (expanded by default) */}
              <CommentSection
                checkinId={post.id}
                initialCommentsCount={post.commentsCount || 0}
                initialLikesCount={post.likesCount || 0}
                initialLikedByCurrentUser={Boolean(post.likedByCurrentUser)}
                isMember={true}
                currentUserId={user?.id}
                defaultExpanded={true}
              />
            </article>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
};

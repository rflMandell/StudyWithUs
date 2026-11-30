import React from 'react';
import { Link } from 'react-router-dom';
import { Users, Globe, Lock, ChevronRight } from 'lucide-react';

export interface CommunityMiniProfileProps {
  communityId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  visibility?: 'PUBLIC' | 'PRIVATE' | null;
  membersCount?: number | null;
}

export const CommunityMiniProfile: React.FC<CommunityMiniProfileProps> = ({
  communityId,
  name,
  description,
  imageUrl,
  visibility,
  membersCount,
}) => {
  const isPrivate = visibility === 'PRIVATE';

  return (
    <div
      className="card"
      data-testid="community-mini-profile"
      style={{
        padding: '1rem 1.25rem',
        marginBottom: '1rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap',
        backgroundColor: 'var(--bg-card)',
        border: '1px solid var(--border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0, flex: '1 1 240px' }}>
        <Link
          to={`/communities/${communityId}`}
          aria-label={`Abrir comunidade ${name}`}
          style={{
            width: '52px',
            height: '52px',
            borderRadius: '12px',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
            textDecoration: 'none',
          }}
        >
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Users size={24} />
          )}
        </Link>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link
              to={`/communities/${communityId}`}
              style={{
                fontWeight: 700,
                fontSize: '1rem',
                color: 'var(--text-main)',
                textDecoration: 'none',
              }}
            >
              {name}
            </Link>

            {visibility && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '0.15rem 0.5rem',
                  borderRadius: '9999px',
                  backgroundColor: isPrivate ? 'var(--warning-light)' : 'var(--success-light)',
                  color: isPrivate ? 'var(--warning-text)' : 'var(--success)',
                }}
              >
                {isPrivate ? <Lock size={11} /> : <Globe size={11} />}
                <span>{isPrivate ? 'Privada' : 'Pública'}</span>
              </span>
            )}
          </div>

          {membersCount != null && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                marginTop: '0.15rem',
              }}
            >
              <Users size={12} />
              <span>
                {membersCount} {membersCount === 1 ? 'membro' : 'membros'}
              </span>
            </div>
          )}

          {description && (
            <p
              style={{
                fontSize: '0.84rem',
                color: 'var(--text-muted)',
                marginTop: '0.3rem',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                lineHeight: 1.4,
              }}
            >
              {description}
            </p>
          )}
        </div>
      </div>

      <Link
        to={`/communities/${communityId}`}
        className="btn btn-secondary"
        style={{
          width: 'auto',
          padding: '0.45rem 0.9rem',
          fontSize: '0.85rem',
          gap: '0.3rem',
          textDecoration: 'none',
          flexShrink: 0,
        }}
      >
        <span>Ver comunidade</span>
        <ChevronRight size={15} />
      </Link>
    </div>
  );
};

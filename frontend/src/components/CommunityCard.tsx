import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Clock, Globe, Lock, Users } from 'lucide-react';
import { Community } from '../types/community';

interface CommunityCardProps {
  community: Community;
  onJoin?: (communityId: string) => void;
  isJoining?: boolean;
  onRequestJoin?: (communityId: string) => void;
  isRequestingJoin?: boolean;
  hasRequestedJoin?: boolean;
}

export const CommunityCard: React.FC<CommunityCardProps> = ({
  community,
  onJoin,
  isJoining = false,
  onRequestJoin,
  isRequestingJoin = false,
  hasRequestedJoin = false,
}) => {
  const navigate = useNavigate();
  const isMember = Boolean(community.currentUserRole);

  return (
    <div
      className="card card-clickable"
      role="link"
      tabIndex={0}
      onClick={() => navigate(`/communities/${community.id}`)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          navigate(`/communities/${community.id}`);
        }
      }}
      style={{
        padding: 0,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div
        style={{
          height: '76px',
          background: 'linear-gradient(135deg, var(--primary-light) 0%, var(--bg-secondary) 100%)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {community.bannerUrl && (
          <img
            src={community.bannerUrl}
            alt={`Banner de ${community.name}`}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}
      </div>

      <div
        style={{
          padding: '1.25rem 1.5rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: '0.75rem',
            }}
          >
            <span
              className="user-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                backgroundColor: community.visibility === 'PUBLIC' ? '#ecfdf5' : '#fef3c7',
                color: community.visibility === 'PUBLIC' ? '#065f46' : '#92400e',
              }}
            >
              {community.visibility === 'PUBLIC' ? <Globe size={12} /> : <Lock size={12} />}
              {community.visibility === 'PUBLIC' ? 'Pública' : 'Privada'}
            </span>

            <span
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <Users size={14} />
              {community.membersCount} {community.membersCount === 1 ? 'membro' : 'membros'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {community.imageUrl ? (
                <img
                  src={community.imageUrl}
                  alt={`Foto de ${community.name}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <Users size={20} />
              )}
            </div>
            <h3 style={{ fontSize: '1.2rem', marginBottom: 0 }}>{community.name}</h3>
          </div>

          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem', lineHeight: '1.4' }}>
            {community.description || 'Sem descrição fornecida.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', marginTop: 'auto' }}>
          <Link
            to={`/communities/${community.id}`}
            onClick={(e) => e.stopPropagation()}
            className="btn btn-secondary"
            style={{ flex: 1, padding: '0.55rem', fontSize: '0.875rem' }}
          >
            Detalhes
          </Link>

          {isMember ? (
            <span
              className="btn btn-secondary"
              style={{
                flex: 1,
                padding: '0.55rem',
                fontSize: '0.875rem',
                color: '#059669',
                borderColor: '#a7f3d0',
                backgroundColor: '#ecfdf5',
                gap: '0.3rem',
              }}
            >
              <Check size={14} />
              {community.currentUserRole === 'OWNER' ? 'Owner' : 'Membro'}
            </span>
          ) : community.visibility === 'PUBLIC' ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJoin?.(community.id);
              }}
              disabled={isJoining}
              className="btn btn-primary"
              style={{ flex: 1, padding: '0.55rem', fontSize: '0.875rem' }}
            >
              {isJoining ? 'Entrando...' : 'Participar'}
            </button>
          ) : onRequestJoin ? (
            hasRequestedJoin ? (
              <span
                className="btn btn-secondary"
                style={{
                  flex: 1,
                  padding: '0.55rem',
                  fontSize: '0.875rem',
                  color: '#92400e',
                  borderColor: '#fde68a',
                  backgroundColor: '#fef3c7',
                  gap: '0.3rem',
                }}
              >
                <Clock size={14} />
                Solicitação enviada
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestJoin(community.id);
                }}
                disabled={isRequestingJoin}
                className="btn btn-primary"
                style={{ flex: 1, padding: '0.55rem', fontSize: '0.875rem' }}
              >
                {isRequestingJoin ? 'Solicitando...' : 'Solicitar entrada'}
              </button>
            )
          ) : (
            <span
              className="btn btn-secondary"
              style={{ flex: 1, padding: '0.55rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}
            >
              Privada
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

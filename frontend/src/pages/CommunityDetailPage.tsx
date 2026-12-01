import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  Globe,
  Lock,
  ShieldCheck,
  UserPlus,
  LogOut,
  Check,
  X,
  UserMinus,
  Settings,
  BookOpen,
  Trophy,
  Flame,
  Camera,
  Clock,
} from 'lucide-react';
import { Community, CommunityJoinRequest, CommunityMember, CommunityRole } from '../types/community';
import { CommunityStreak } from '../types/streak';
import { communityService } from '../services/communityService';
import { mediaService } from '../services/mediaService';
import { streakService } from '../services/streakService';
import { AppShell } from '../components/AppShell';
import { UserSearchBar } from '../components/UserSearchBar';
import { AlertError } from '../components/AlertError';
import { CheckinFeed } from '../components/CheckinFeed';
import { RankingView } from '../components/RankingView';
import { CommunitySettingsTab } from '../components/CommunitySettingsTab';
import { useAuth } from '../hooks/useAuth';

export const CommunityDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [community, setCommunity] = useState<Community | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [joinRequests, setJoinRequests] = useState<CommunityJoinRequest[]>([]);
  const [communityStreak, setCommunityStreak] = useState<CommunityStreak | null>(null);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [activeTab, setActiveTab] = useState<'feed' | 'ranking' | 'members' | 'requests' | 'settings'>('feed');

  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bannerInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const isOwner = community?.currentUserRole === 'OWNER';
  const isAdmin = community?.currentUserRole === 'ADMIN' || isOwner;
  const isMember = !!community?.currentUserRole;

  const loadData = async (commId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const [commData, membersData] = await Promise.all([
        communityService.getCommunityDetails(commId),
        communityService.listMembers(commId),
      ]);
      setCommunity(commData);
      setMembers(membersData.content);

      if (commData.currentUserRole === 'OWNER' || commData.currentUserRole === 'ADMIN') {
        const requestsData = await communityService.listJoinRequests(commId);
        setJoinRequests(requestsData.content);
      }

      if (commData.currentUserRole) {
        try {
          const streakData = await streakService.getCommunityStreak(commId);
          setCommunityStreak(streakData);
        } catch {
          // ignore
        }
      }
    } catch (err: any) {
      setError('Não foi possível carregar os detalhes da comunidade.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      loadData(id);
    }
  }, [id]);

  const handleJoin = async () => {
    if (!community) return;
    setActionLoading(true);
    setError(null);
    try {
      await communityService.joinCommunity(community.id);
      await loadData(community.id);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.code || 'Erro ao participar da comunidade.';
      setError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestJoin = async () => {
    if (!community) return;
    setActionLoading(true);
    setError(null);
    try {
      await communityService.requestJoin(community.id);
      setHasPendingRequest(true);
      alert('Solicitação de entrada enviada com sucesso! Aguarde a aprovação de um administrador.');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.code || 'Erro ao solicitar entrada.';
      if (err.response?.data?.code === 'JOIN_REQUEST_ALREADY_PENDING') {
        setHasPendingRequest(true);
      }
      setError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeave = async () => {
    if (!community) return;
    if (!confirm('Deseja realmente sair desta comunidade?')) return;

    setActionLoading(true);
    setError(null);
    try {
      await communityService.leaveCommunity(community.id);
      await loadData(community.id);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.code || 'Erro ao sair da comunidade.';
      setError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveRequest = async (requestId: string) => {
    if (!community) return;
    setActionLoading(true);
    try {
      await communityService.approveJoinRequest(community.id, requestId);
      await loadData(community.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erro ao aprovar solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    if (!community) return;
    setActionLoading(true);
    try {
      await communityService.rejectJoinRequest(community.id, requestId);
      await loadData(community.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erro ao rejeitar solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateRole = async (targetUserId: string, newRole: CommunityRole) => {
    if (!community) return;
    if (newRole === 'OWNER' && !confirm('Transferir a posse da comunidade para outro usuário tornará você um administrador. Deseja continuar?')) {
      return;
    }

    setActionLoading(true);
    try {
      await communityService.updateMemberRole(community.id, targetUserId, newRole);
      await loadData(community.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erro ao alterar papel.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async (targetUserId: string, memberName: string) => {
    if (!community) return;
    if (!confirm(`Deseja remover o membro "${memberName}" da comunidade?`)) return;

    setActionLoading(true);
    try {
      await communityService.removeMember(community.id, targetUserId);
      await loadData(community.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erro ao remover membro.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !community) return;

    setError(null);
    setStatusMessage(null);
    setIsUploadingBanner(true);
    try {
      mediaService.validateImageFile(file);
      const uploaded = await mediaService.uploadImage(file, 'COMMUNITY_BANNER', community.id);
      const updated = await communityService.uploadCommunityBanner(community.id, uploaded.id);
      setCommunity(updated);
      setStatusMessage('Banner da comunidade atualizado com sucesso!');
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.code ||
        err.message ||
        'Erro ao atualizar banner da comunidade.';
      setError(msg);
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleQuickPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !community) return;

    setError(null);
    setStatusMessage(null);
    setIsUploadingPhoto(true);
    try {
      mediaService.validateImageFile(file);
      const uploaded = await mediaService.uploadImage(file, 'COMMUNITY_COVER', community.id);
      const updated = await communityService.uploadCommunityPhoto(community.id, uploaded.id);
      setCommunity(updated);
      setStatusMessage('Foto da comunidade atualizada com sucesso!');
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.code ||
        err.message ||
        'Erro ao atualizar foto da comunidade.';
      setError(msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const canManageMember = (targetMember: CommunityMember) => {
    if (!isAdmin) return false;
    if (targetMember.userId === user?.id) return false;
    if (targetMember.role === 'OWNER') return false;
    if (community?.currentUserRole === 'ADMIN' && targetMember.role === 'ADMIN') return false;
    return true;
  };

  return (
    <AppShell rightSidebar={<div className="widget-stack"><UserSearchBar /></div>}>
      <div className="container">
        <Link
          to="/communities"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.9rem' }}
        >
          <ArrowLeft size={16} />
          <span>Voltar para comunidades</span>
        </Link>

        <AlertError message={error} />

        {statusMessage && (
          <div
            role="status"
            style={{
              backgroundColor: 'var(--success-light)',
              color: 'var(--success)',
              border: '1px solid var(--success)',
              padding: '0.85rem 1rem',
              borderRadius: '6px',
              fontSize: '0.875rem',
              fontWeight: 500,
              marginBottom: '1.25rem',
            }}
          >
            {statusMessage}
          </div>
        )}

        {isLoading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>Carregando detalhes...</p>
        ) : community ? (
          <div>
            <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: '2rem' }}>
              {/* Top Banner */}
              <div
                style={{
                  height: '180px',
                  position: 'relative',
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 50%, var(--lilac) 100%)',
                }}
              >
                {community.bannerUrl && (
                  <img
                    src={community.bannerUrl}
                    alt={`Banner da comunidade ${community.name}`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                )}

                {isOwner && (
                  <>
                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleQuickBannerChange}
                      style={{ display: 'none' }}
                      aria-label="Selecionar banner da comunidade"
                    />
                    <button
                      type="button"
                      onClick={() => bannerInputRef.current?.click()}
                      disabled={isUploadingBanner}
                      className="btn btn-secondary"
                      style={{
                        position: 'absolute',
                        bottom: '0.75rem',
                        right: '0.75rem',
                        width: 'auto',
                        padding: '0.45rem 0.85rem',
                        fontSize: '0.825rem',
                        gap: '0.4rem',
                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                      }}
                    >
                      <Camera size={14} />
                      <span>{isUploadingBanner ? 'Enviando...' : 'Alterar banner'}</span>
                    </button>
                  </>
                )}
              </div>

              {/* Header Content */}
              <div style={{ padding: '0 1.5rem 1.5rem' }}>
                <div
                  style={{
                    width: '84px',
                    height: '84px',
                    marginTop: '-42px',
                    marginBottom: '0.9rem',
                    borderRadius: '16px',
                    border: '4px solid var(--bg-card)',
                    position: 'relative',
                    backgroundColor: 'var(--primary-light)',
                    color: 'var(--primary)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {community.imageUrl ? (
                      <img
                        src={community.imageUrl}
                        alt={`Foto da comunidade ${community.name}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    ) : (
                      <Users size={34} />
                    )}
                  </div>

                  {isOwner && (
                    <>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleQuickPhotoChange}
                        style={{ display: 'none' }}
                        aria-label="Selecionar foto da comunidade"
                      />
                      <button
                        type="button"
                        aria-label="Alterar foto da comunidade"
                        title="Alterar foto da comunidade"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={isUploadingPhoto}
                        style={{
                          position: 'absolute',
                          bottom: '-6px',
                          right: '-6px',
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--primary)',
                          color: '#ffffff',
                          border: '2px solid var(--bg-card)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: isUploadingPhoto ? 'wait' : 'pointer',
                        }}
                      >
                        <Camera size={14} />
                      </button>
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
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

                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Fuso: {community.timezone}
                      </span>

                      {isMember && communityStreak && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            backgroundColor: '#fff7ed',
                            color: '#c2410c',
                            padding: '0.2rem 0.6rem',
                            borderRadius: '9999px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: '1px solid #fed7aa',
                          }}
                        >
                          <Flame size={14} color="#ea580c" />
                          <span>{communityStreak.currentStreak} {communityStreak.currentStreak === 1 ? 'dia de sequência' : 'dias de sequência'}</span>
                          {communityStreak.longestStreak > 0 && (
                            <span style={{ color: '#9a3412', fontWeight: 500, fontSize: '0.75rem' }}>
                              (Recorde: {communityStreak.longestStreak})
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <h1 style={{ fontSize: '1.85rem', fontWeight: 700 }}>{community.name}</h1>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem', maxWidth: '700px' }}>
                      {community.description || 'Sem descrição.'}
                    </p>
                  </div>

                  <div>
                    {!community.currentUserRole ? (
                      community.visibility === 'PUBLIC' ? (
                        <button
                          onClick={handleJoin}
                          disabled={actionLoading}
                          className="btn btn-primary"
                          style={{ width: 'auto', gap: '0.4rem' }}
                        >
                          <UserPlus size={18} />
                          <span>{actionLoading ? 'Entrando...' : 'Participar da Comunidade'}</span>
                        </button>
                      ) : hasPendingRequest ? (
                        <span className="user-badge" style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '0.5rem 0.8rem', fontSize: '0.9rem' }}>
                          Solicitação Enviada (Pendente)
                        </span>
                      ) : (
                        <button
                          onClick={handleRequestJoin}
                          disabled={actionLoading}
                          className="btn btn-primary"
                          style={{ width: 'auto', gap: '0.4rem', backgroundColor: '#d97706' }}
                        >
                          <Lock size={18} />
                          <span>{actionLoading ? 'Solicitando...' : 'Solicitar Entrada'}</span>
                        </button>
                      )
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <span className="user-badge" style={{ backgroundColor: '#ecfdf5', color: '#065f46', fontSize: '0.9rem', padding: '0.4rem 0.8rem' }}>
                          Papel: {community.currentUserRole}
                        </span>

                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('settings')}
                            className="btn btn-secondary"
                            style={{ width: 'auto', gap: '0.35rem' }}
                          >
                            <Settings size={16} />
                            <span>Configurações</span>
                          </button>
                        )}

                        {community.currentUserRole !== 'OWNER' && (
                          <button
                            onClick={handleLeave}
                            disabled={actionLoading}
                            className="btn btn-secondary"
                            style={{ width: 'auto', gap: '0.3rem', color: '#dc2626' }}
                          >
                            <LogOut size={16} />
                            <span>Sair</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', flexWrap: 'wrap' }}>
              <button
                onClick={() => setActiveTab('feed')}
                className="btn"
                style={{
                  width: 'auto',
                  backgroundColor: activeTab === 'feed' ? 'var(--primary)' : 'transparent',
                  color: activeTab === 'feed' ? '#fff' : 'var(--text-muted)',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <BookOpen size={16} style={{ marginRight: '0.4rem', verticalAlign: 'middle' }} />
                Check-ins & Feed
              </button>

              <button
                onClick={() => setActiveTab('ranking')}
                className="btn"
                style={{
                  width: 'auto',
                  backgroundColor: activeTab === 'ranking' ? 'var(--primary)' : 'transparent',
                  color: activeTab === 'ranking' ? '#fff' : 'var(--text-muted)',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <Trophy size={16} style={{ marginRight: '0.4rem', verticalAlign: 'middle' }} />
                Ranking
              </button>

              <button
                onClick={() => setActiveTab('members')}
                className="btn"
                style={{
                  width: 'auto',
                  backgroundColor: activeTab === 'members' ? 'var(--primary)' : 'transparent',
                  color: activeTab === 'members' ? '#fff' : 'var(--text-muted)',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <Users size={16} style={{ marginRight: '0.4rem', verticalAlign: 'middle' }} />
                Membros ({community.membersCount})
              </button>

              {isAdmin && (
                <button
                  onClick={() => setActiveTab('requests')}
                  className="btn"
                  style={{
                    width: 'auto',
                    backgroundColor: activeTab === 'requests' ? 'var(--primary)' : 'transparent',
                    color: activeTab === 'requests' ? '#fff' : 'var(--text-muted)',
                    border: 'none',
                    padding: '0.5rem 1rem',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                  }}
                >
                  <Clock size={16} style={{ marginRight: '0.4rem', verticalAlign: 'middle' }} />
                  Solicitações Pendentes ({joinRequests.length})
                </button>
              )}

              {isOwner && (
                <button
                  onClick={() => setActiveTab('settings')}
                  className="btn"
                  style={{
                    width: 'auto',
                    backgroundColor: activeTab === 'settings' ? 'var(--primary)' : 'transparent',
                    color: activeTab === 'settings' ? '#fff' : 'var(--text-muted)',
                    border: 'none',
                    padding: '0.5rem 1rem',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                  }}
                >
                  <Settings size={16} style={{ marginRight: '0.4rem', verticalAlign: 'middle' }} />
                  Configurações
                </button>
              )}
            </div>

            {activeTab === 'feed' && (
              <CheckinFeed
                communityId={community.id}
                isMember={isMember}
                currentUserRole={community.currentUserRole}
                currentUserId={user?.id}
                members={members}
              />
            )}

            {activeTab === 'ranking' && (
              <RankingView
                communityId={community.id}
                isMember={isMember}
                currentUserId={user?.id}
              />
            )}

            {activeTab === 'requests' && isAdmin && (
              <div className="card">
                <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.25rem' }}>
                  Solicitações de Entrada Pendentes
                </h2>

                {joinRequests.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Nenhuma solicitação pendente no momento.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {joinRequests.map((req) => (
                      <div
                        key={req.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.85rem 1.25rem',
                          backgroundColor: '#fffbeb',
                          borderRadius: '8px',
                          border: '1px solid #fde68a',
                        }}
                      >
                        <div>
                          <p style={{ fontWeight: 600 }}>Usuário: {req.userId}</p>
                          <p style={{ fontSize: '0.8rem', color: '#92400e' }}>
                            Solicitado em: {new Date(req.createdAt).toLocaleString()}
                          </p>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => handleApproveRequest(req.id)}
                            disabled={actionLoading}
                            className="btn btn-primary"
                            style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', gap: '0.3rem', backgroundColor: '#059669' }}
                          >
                            <Check size={16} />
                            <span>Aprovar</span>
                          </button>

                          <button
                            onClick={() => handleRejectRequest(req.id)}
                            disabled={actionLoading}
                            className="btn btn-secondary"
                            style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', gap: '0.3rem', color: '#dc2626' }}
                          >
                            <X size={16} />
                            <span>Rejeitar</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'members' && (
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <Users size={20} color="var(--primary)" />
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Membros ({community.membersCount})</h2>
                </div>

                {members.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Nenhum membro listado.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {members.map((member) => (
                      <div
                        key={member.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.75rem 1rem',
                          backgroundColor: 'var(--bg-main)',
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                        }}
                      >
                        <div>
                          <p style={{ fontWeight: 600 }}>{member.name}</p>
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>@{member.username}</p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span
                            className="user-badge"
                            style={{
                              backgroundColor:
                                member.role === 'OWNER' ? '#fef3c7' : member.role === 'ADMIN' ? 'var(--primary-light)' : 'var(--bg-secondary)',
                              color:
                                member.role === 'OWNER' ? '#92400e' : member.role === 'ADMIN' ? 'var(--primary)' : 'var(--text-muted)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                            }}
                          >
                            {member.role === 'OWNER' && <ShieldCheck size={14} />}
                            {member.role}
                          </span>

                          {canManageMember(member) && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <select
                                className="form-control"
                                style={{ padding: '0.3rem 0.5rem', fontSize: '0.85rem', width: 'auto' }}
                                value={member.role}
                                onChange={(e) => handleUpdateRole(member.userId, e.target.value as CommunityRole)}
                                disabled={actionLoading}
                              >
                                <option value="MEMBER">MEMBER</option>
                                <option value="MODERATOR">MODERATOR</option>
                                {isOwner && <option value="ADMIN">ADMIN</option>}
                                {isOwner && <option value="OWNER">Transferir OWNER</option>}
                              </select>

                              <button
                                onClick={() => handleRemoveMember(member.userId, member.name)}
                                disabled={actionLoading}
                                title="Remover membro"
                                className="btn btn-secondary"
                                style={{ padding: '0.35rem 0.5rem', width: 'auto', color: '#dc2626' }}
                              >
                                <UserMinus size={16} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {activeTab === 'settings' && isOwner && (
              <CommunitySettingsTab
                community={community}
                onUpdated={(updated) => setCommunity(updated)}
              />
            )}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
};

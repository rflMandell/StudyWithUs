import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Image, Lock, Save, Trash2, Upload, Users } from 'lucide-react';
import { Community, CommunityVisibility, UpdateCommunityData } from '../types/community';
import { communityService } from '../services/communityService';
import { mediaService } from '../services/mediaService';
import { AlertError } from './AlertError';

interface CommunitySettingsTabProps {
  community: Community;
  onUpdated: (updated: Community) => void;
}

const COMMON_TIMEZONES = [
  { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo (Brasília)' },
  { value: 'America/Fortaleza', label: 'America/Fortaleza (Nordeste)' },
  { value: 'America/Manaus', label: 'America/Manaus (Amazonas)' },
  { value: 'America/New_York', label: 'America/New_York (Nova York)' },
  { value: 'Europe/Lisbon', label: 'Europe/Lisbon (Lisboa)' },
  { value: 'Europe/London', label: 'Europe/London (Londres)' },
  { value: 'UTC', label: 'UTC' },
];

const RANKING_TYPES = [
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'ALL_TIME', label: 'Geral' },
];

export const CommunitySettingsTab: React.FC<CommunitySettingsTabProps> = ({ community, onUpdated }) => {
  const [name, setName] = useState(community.name);
  const [description, setDescription] = useState(community.description ?? '');
  const [visibility, setVisibility] = useState<CommunityVisibility>(community.visibility);
  const [timezone, setTimezone] = useState(community.timezone || 'America/Sao_Paulo');
  const [rankingType, setRankingType] = useState(community.rankingType || 'WEEKLY');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);

  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(community.name);
    setDescription(community.description ?? '');
    setVisibility(community.visibility);
    setTimezone(community.timezone || 'America/Sao_Paulo');
    setRankingType(community.rankingType || 'WEEKLY');
  }, [community]);

  useEffect(() => {
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemoveImage(false);
  }, [community.id, community.imageUrl]);

  useEffect(() => {
    setBannerFile(null);
    setBannerPreviewUrl(null);
    setRemoveBanner(false);
  }, [community.id, community.bannerUrl]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
    };
  }, [bannerPreviewUrl]);

  const timezoneOptions = useMemo(() => {
    const currentTz = community.timezone?.trim();
    if (currentTz && !COMMON_TIMEZONES.some((tz) => tz.value === currentTz)) {
      return [...COMMON_TIMEZONES, { value: currentTz, label: currentTz }];
    }
    return COMMON_TIMEZONES;
  }, [community.timezone]);

  const displayedPhotoUrl = removeImage ? null : photoPreviewUrl || community.imageUrl || null;
  const displayedBannerUrl = removeBanner ? null : bannerPreviewUrl || community.bannerUrl || null;

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSuccessMessage(null);
    try {
      mediaService.validateImageFile(file);
      const objectUrl = URL.createObjectURL(file);
      setPhotoFile(file);
      setPhotoPreviewUrl(objectUrl);
      setRemoveImage(false);
    } catch (err: any) {
      setError(err.message || 'Não foi possível selecionar a foto da comunidade.');
    }
  };

  const handleBannerSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSuccessMessage(null);
    try {
      mediaService.validateImageFile(file);
      const objectUrl = URL.createObjectURL(file);
      setBannerFile(file);
      setBannerPreviewUrl(objectUrl);
      setRemoveBanner(false);
    } catch (err: any) {
      setError(err.message || 'Não foi possível selecionar o banner da comunidade.');
    }
  };

  const handleRemovePhoto = () => {
    setError(null);
    setSuccessMessage(null);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemoveImage(Boolean(community.imageUrl));
  };

  const handleRemoveBanner = () => {
    setError(null);
    setSuccessMessage(null);
    setBannerFile(null);
    setBannerPreviewUrl(null);
    setRemoveBanner(Boolean(community.bannerUrl));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError('O nome da comunidade deve ter entre 2 e 100 caracteres.');
      return;
    }

    setIsSaving(true);
    try {
      if (photoFile) {
        const uploadedPhoto = await mediaService.uploadImage(photoFile, 'COMMUNITY_COVER', community.id);
        await communityService.uploadCommunityPhoto(community.id, uploadedPhoto.id);
      }

      if (bannerFile) {
        const uploadedBanner = await mediaService.uploadImage(bannerFile, 'COMMUNITY_BANNER', community.id);
        await communityService.uploadCommunityBanner(community.id, uploadedBanner.id);
      }

      const payload: UpdateCommunityData = {
        name: trimmedName,
        description: trimmedDescription,
        visibility,
        timezone,
        rankingType,
      };
      if (removeImage) {
        payload.removeImage = true;
      }
      if (removeBanner) {
        payload.removeBanner = true;
      }

      const updatedCommunity = await communityService.updateCommunity(community.id, payload);

      setPhotoFile(null);
      setPhotoPreviewUrl(null);
      setRemoveImage(false);
      setBannerFile(null);
      setBannerPreviewUrl(null);
      setRemoveBanner(false);

      onUpdated(updatedCommunity);
      setSuccessMessage('Configurações da comunidade atualizadas com sucesso!');
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.code ||
        err.message ||
        'Erro ao atualizar configurações da comunidade.';
      setError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="card">
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)' }}>
          Configurações da Comunidade
        </h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
          Personalize a aparência, informações gerais e privacidade da sua comunidade.
        </p>
      </div>

      <AlertError message={error} />

      {successMessage && (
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
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Aparência (Foto de Perfil e Banner) */}
        <section
          style={{
            paddingBottom: '1.5rem',
            marginBottom: '1.5rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-main)' }}>
            Aparência (Foto de Perfil e Banner)
          </h3>

          {/* Banner */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.5rem',
                color: 'var(--text-main)',
              }}
            >
              Banner da Comunidade
            </label>
            <div
              style={{
                height: '150px',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid var(--border)',
                background: 'linear-gradient(135deg, var(--primary) 0%, #312e81 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '0.75rem',
              }}
            >
              {displayedBannerUrl ? (
                <img
                  src={displayedBannerUrl}
                  alt={`Prévia do banner de ${community.name}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ffffff', opacity: 0.85 }}>
                  <Image size={20} />
                  <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>Nenhum banner definido</span>
                </div>
              )}
            </div>

            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              onChange={handleBannerSelect}
              style={{ display: 'none' }}
              aria-label="Selecionar banner da comunidade"
            />

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => bannerInputRef.current?.click()}
                disabled={isSaving}
                style={{ width: 'auto', gap: '0.4rem', padding: '0.5rem 0.9rem', fontSize: '0.875rem' }}
              >
                <Upload size={15} />
                <span>Alterar banner</span>
              </button>

              {displayedBannerUrl && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleRemoveBanner}
                  disabled={isSaving}
                  style={{
                    width: 'auto',
                    gap: '0.4rem',
                    padding: '0.5rem 0.9rem',
                    fontSize: '0.875rem',
                    color: 'var(--danger)',
                  }}
                >
                  <Trash2 size={15} />
                  <span>Remover banner</span>
                </button>
              )}
            </div>
          </div>

          {/* Foto de Perfil */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.5rem',
                color: 'var(--text-main)',
              }}
            >
              Foto de Perfil da Comunidade
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '80px',
                  height: '80px',
                  borderRadius: '14px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--bg-secondary)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                {displayedPhotoUrl ? (
                  <img
                    src={displayedPhotoUrl}
                    alt={`Prévia da foto de ${community.name}`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <Users size={30} />
                )}
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onChange={handlePhotoSelect}
                style={{ display: 'none' }}
                aria-label="Selecionar foto da comunidade"
              />

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={isSaving}
                  style={{ width: 'auto', gap: '0.4rem', padding: '0.5rem 0.9rem', fontSize: '0.875rem' }}
                >
                  <Upload size={15} />
                  <span>Alterar foto</span>
                </button>

                {displayedPhotoUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleRemovePhoto}
                    disabled={isSaving}
                    style={{
                      width: 'auto',
                      gap: '0.4rem',
                      padding: '0.5rem 0.9rem',
                      fontSize: '0.875rem',
                      color: 'var(--danger)',
                    }}
                  >
                    <Trash2 size={15} />
                    <span>Remover foto</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Informações da Comunidade */}
        <section
          style={{
            paddingBottom: '1.5rem',
            marginBottom: '1.5rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-main)' }}>
            Informações da Comunidade
          </h3>

          <div className="form-group">
            <label htmlFor="community-name">Nome *</label>
            <input
              id="community-name"
              type="text"
              className="form-control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={100}
              disabled={isSaving}
              placeholder="Nome da comunidade"
            />
          </div>

          <div className="form-group">
            <label htmlFor="community-description">Descrição</label>
            <textarea
              id="community-description"
              className="form-control"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              disabled={isSaving}
              placeholder="Descreva os objetivos e regras da comunidade..."
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.3rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {description.length}/1000
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="community-timezone">Fuso Horário</label>
              <select
                id="community-timezone"
                className="form-control"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                disabled={isSaving}
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="community-ranking-type">Tipo de Ranking</label>
              <select
                id="community-ranking-type"
                className="form-control"
                value={rankingType}
                onChange={(e) => setRankingType(e.target.value)}
                disabled={isSaving}
              >
                {RANKING_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Visibilidade / Privacidade */}
        <section style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-main)' }}>
            Visibilidade / Privacidade
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <button
              type="button"
              aria-pressed={visibility === 'PUBLIC'}
              onClick={() => setVisibility('PUBLIC')}
              disabled={isSaving}
              className={`btn ${visibility === 'PUBLIC' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ gap: '0.45rem', padding: '0.65rem 1rem' }}
            >
              <Globe size={16} />
              <span>Pública</span>
            </button>

            <button
              type="button"
              aria-pressed={visibility === 'PRIVATE'}
              onClick={() => setVisibility('PRIVATE')}
              disabled={isSaving}
              className={`btn ${visibility === 'PRIVATE' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ gap: '0.45rem', padding: '0.65rem 1rem' }}
            >
              <Lock size={16} />
              <span>Privada</span>
            </button>
          </div>

          <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
            {visibility === 'PUBLIC'
              ? 'Comunidade pública: qualquer estudante pode encontrar e participar diretamente.'
              : 'Comunidade privada: novos membros precisam solicitar entrada e aguardar aprovação de um administrador.'}
          </p>
        </section>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={isSaving}
            className="btn btn-primary"
            style={{ width: 'auto', gap: '0.45rem', padding: '0.7rem 1.4rem' }}
          >
            <Save size={16} />
            <span>{isSaving ? 'Salvando...' : 'Salvar alterações'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

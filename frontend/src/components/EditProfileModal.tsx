import React, { useEffect, useRef, useState } from 'react';
import { Camera, Save, Trash2, Upload, X } from 'lucide-react';
import { UpdateUserData, User } from '../types/auth';
import { mediaService } from '../services/mediaService';
import { userService } from '../services/userService';
import { AlertError } from './AlertError';

export interface EditProfileModalProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
  onSaved: (updatedUser: User) => void;
}

function createPreviewUrl(file: File | null): string | null {
  if (!file || typeof URL.createObjectURL !== 'function') return null;
  return URL.createObjectURL(file);
}

function revokePreviewUrl(url: string | null): void {
  if (url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
  }
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  user,
  onClose,
  onSaved,
}) => {
  const [formData, setFormData] = useState<UpdateUserData>({
    name: user.name || '',
    bio: user.bio || '',
    institution: user.institution || '',
    course: user.course || '',
    studyGoal: user.studyGoal || '',
    birthDate: user.birthDate || '',
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      name: user.name || '',
      bio: user.bio || '',
      institution: user.institution || '',
      course: user.course || '',
      studyGoal: user.studyGoal || '',
      birthDate: user.birthDate || '',
    });
    setAvatarFile(null);
    setBannerFile(null);
    setRemoveBanner(false);
    setError(null);
  }, [isOpen, user]);

  useEffect(() => {
    const url = createPreviewUrl(avatarFile);
    setAvatarPreviewUrl(url);
    return () => revokePreviewUrl(url);
  }, [avatarFile]);

  useEffect(() => {
    const url = createPreviewUrl(bannerFile);
    setBannerPreviewUrl(url);
    return () => revokePreviewUrl(url);
  }, [bannerFile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (isSaving) return;
    onClose();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      mediaService.validateImageFile(file);
      setError(null);
      setAvatarFile(file);
    } catch (err: any) {
      setError(err.message || 'Imagem de perfil inválida.');
    }
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      mediaService.validateImageFile(file);
      setError(null);
      setBannerFile(file);
      setRemoveBanner(false);
    } catch (err: any) {
      setError(err.message || 'Imagem de banner inválida.');
    }
  };

  const handleRemoveBanner = () => {
    setBannerFile(null);
    setRemoveBanner(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      setError('O nome é obrigatório.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      if (avatarFile) {
        const uploadedAvatar = await mediaService.uploadImage(avatarFile, 'AVATAR');
        await userService.uploadAvatar(uploadedAvatar.id);
      }

      if (bannerFile) {
        const uploadedBanner = await mediaService.uploadImage(bannerFile, 'USER_BANNER');
        await userService.uploadBanner(uploadedBanner.id);
      }

      const updated = await userService.updateProfile({
        name: formData.name.trim(),
        bio: formData.bio?.trim() || undefined,
        institution: formData.institution?.trim() || undefined,
        course: formData.course?.trim() || undefined,
        studyGoal: formData.studyGoal?.trim() || undefined,
        birthDate: formData.birthDate || undefined,
        ...(removeBanner ? { removeBanner: true } : {}),
      });

      onSaved(updated);
      onClose();
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.code ||
        err.message ||
        'Erro ao atualizar perfil.';
      setError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const displayedBannerUrl = removeBanner ? null : bannerPreviewUrl || user.bannerUrl || null;
  const displayedAvatarUrl = avatarPreviewUrl || user.avatarUrl || null;
  const hasBanner = Boolean(displayedBannerUrl) || Boolean(bannerFile);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editar Perfil"
      onClick={handleClose}
      className="modal-backdrop"
    >
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '640px',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1rem',
          }}
        >
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Editar Perfil
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            aria-label="Fechar modal"
            className="btn btn-ghost"
            style={{ padding: '0.35rem', width: 'auto' }}
          >
            <X size={20} />
          </button>
        </div>

        <AlertError message={error} />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Banner Preview & Controls */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.4rem' }}>
              Banner do Perfil
            </label>
            <div
              style={{
                position: 'relative',
                height: '130px',
                borderRadius: '10px',
                overflow: 'hidden',
                border: '1px solid var(--border)',
                background: 'linear-gradient(135deg, var(--primary-light) 0%, var(--bg-secondary) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {displayedBannerUrl ? (
                <img
                  src={displayedBannerUrl}
                  alt="Pré-visualização do banner"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  {bannerFile ? bannerFile.name : 'Sem banner personalizado'}
                </span>
              )}
            </div>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              onChange={handleBannerFileChange}
              style={{ display: 'none' }}
              aria-label="Selecionar banner do perfil"
            />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                disabled={isSaving}
                className="btn btn-secondary"
                style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
              >
                <Upload size={14} />
                <span>{hasBanner ? 'Alterar Banner' : 'Selecionar Banner'}</span>
              </button>
              {hasBanner && (
                <button
                  type="button"
                  onClick={handleRemoveBanner}
                  disabled={isSaving}
                  className="btn btn-secondary"
                  style={{
                    width: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.85rem',
                    color: 'var(--danger)',
                  }}
                >
                  <Trash2 size={14} />
                  <span>Remover Banner</span>
                </button>
              )}
            </div>
          </div>

          {/* Avatar Preview & Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.6rem',
                overflow: 'hidden',
                flexShrink: 0,
                border: '2px solid var(--border)',
              }}
            >
              {displayedAvatarUrl ? (
                <img
                  src={displayedAvatarUrl}
                  alt="Pré-visualização da foto de perfil"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                (formData.name || user.name).charAt(0).toUpperCase()
              )}
            </div>
            <div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onChange={handleAvatarFileChange}
                style={{ display: 'none' }}
                aria-label="Selecionar foto de perfil"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={isSaving}
                className="btn btn-secondary"
                style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
              >
                <Camera size={14} />
                <span>{avatarFile ? avatarFile.name : 'Alterar Foto de Perfil'}</span>
              </button>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                JPEG, PNG ou WebP (máx. 5 MB)
              </p>
            </div>
          </div>

          {/* Profile Fields */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
                Nome Completo *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                className="input"
                disabled={isSaving}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
                Instituição de Ensino
              </label>
              <input
                type="text"
                name="institution"
                value={formData.institution}
                onChange={handleInputChange}
                placeholder="Ex: USP, Unicamp, IFSP"
                className="input"
                disabled={isSaving}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
                Curso
              </label>
              <input
                type="text"
                name="course"
                value={formData.course}
                onChange={handleInputChange}
                placeholder="Ex: Ciência da Computação"
                className="input"
                disabled={isSaving}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
                Meta de Estudo
              </label>
              <input
                type="text"
                name="studyGoal"
                value={formData.studyGoal}
                onChange={handleInputChange}
                placeholder="Ex: Passar na residência, Estágio em tech"
                className="input"
                disabled={isSaving}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
                Data de Nascimento
              </label>
              <input
                type="date"
                name="birthDate"
                value={formData.birthDate}
                onChange={handleInputChange}
                className="input"
                disabled={isSaving}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.25rem' }}>
              Biografia
            </label>
            <textarea
              name="bio"
              value={formData.bio}
              onChange={handleInputChange}
              rows={3}
              placeholder="Conte um pouco sobre sua rotina e objetivos acadêmicos..."
              className="input"
              disabled={isSaving}
              style={{ width: '100%', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.25rem' }}>
            <button
              type="button"
              onClick={handleClose}
              disabled={isSaving}
              className="btn btn-secondary"
              style={{ width: 'auto' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="btn btn-primary"
              style={{ width: 'auto', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Save size={16} />
              {isSaving ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

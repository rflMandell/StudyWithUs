import React, { useEffect, useRef, useState } from 'react';
import { Image, Send, X } from 'lucide-react';
import { checkinService } from '../services/checkinService';
import { mediaService } from '../services/mediaService';
import { useAuth } from '../hooks/useAuth';
import { getAvatarBorderStyle } from '../utils/levelCosmetics';
import { generateUUID } from '../utils/uuid';
import { AlertError } from './AlertError';

interface FeedPostComposerProps {
  communityId?: string | null;
  communityName?: string | null;
  onCreated: () => Promise<void> | void;
}

/**
 * Inline post composer rendered at the top of the feed box (non-sticky).
 */
export const FeedPostComposer: React.FC<FeedPostComposerProps> = ({
  communityId,
  communityName,
  onCreated,
}) => {
  const { user } = useAuth();
  const [caption, setCaption] = useState('');
  const [countsAsCheckin, setCountsAsCheckin] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearSelectedFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      mediaService.validateImageFile(file);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Arquivo de imagem inválido.');
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !selectedFile) {
      setError('Escreva algo ou anexe uma imagem para publicar.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      let mediaKeys: string[] = [];
      if (selectedFile) {
        const uploaded = await mediaService.uploadImage(selectedFile, 'CHECKIN');
        mediaKeys = [uploaded.storageKey];
      }

      await checkinService.createCheckin(
        {
          ...(communityId ? { communityId } : {}),
          caption: caption.trim() || undefined,
          mediaKeys,
          countsAsCheckin,
        },
        generateUUID()
      );

      setCaption('');
      setCountsAsCheckin(true);
      clearSelectedFile();
      await onCreated();
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.code ||
        err.message ||
        'Erro ao publicar post.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="feed-post-composer"
      className="composer-card"
    >
      <AlertError message={error} />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.8rem', marginBottom: '0.75rem' }}>
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: 'var(--gradient-brand)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: '0.95rem',
            overflow: 'hidden',
            border: getAvatarBorderStyle(user?.activeAvatarBorder),
            flexShrink: 0,
          }}
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name || 'Seu avatar'}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            (user?.name || user?.username || 'E').charAt(0).toUpperCase()
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <textarea
            className="form-control"
            rows={2}
            placeholder={
              communityName
                ? `Compartilhe algo em ${communityName}...`
                : 'Compartilhe o que você está estudando...'
            }
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={isSubmitting}
            style={{
              resize: 'vertical',
              backgroundColor: 'var(--bg-secondary)',
            }}
          />
        </div>
      </div>

      {previewUrl && (
        <div
          style={{
            marginBottom: '0.75rem',
            marginLeft: 'calc(40px + 0.8rem)',
            position: 'relative',
            display: 'inline-block',
          }}
        >
          <img
            src={previewUrl}
            alt="Pré-visualização da imagem do feed"
            style={{
              maxHeight: '180px',
              maxWidth: '100%',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          <button
            type="button"
            onClick={clearSelectedFile}
            disabled={isSubmitting}
            title="Remover imagem"
            aria-label="Remover imagem"
            style={{
              position: 'absolute',
              top: '6px',
              right: '6px',
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              backgroundColor: 'rgba(18, 13, 29, 0.78)',
              color: '#ffffff',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
        aria-label="Anexar imagem ao post do feed"
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          paddingTop: '0.55rem',
          borderTop: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSubmitting}
            style={{
              width: 'auto',
              padding: '0.42rem 0.85rem',
              fontSize: '0.84rem',
              gap: '0.35rem',
              color: 'var(--primary)',
              backgroundColor: 'var(--primary-light)',
              borderColor: 'var(--lavender-soft)',
            }}
          >
            <Image size={15} />
            <span>Foto</span>
          </button>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.84rem',
              color: 'var(--text-muted)',
              fontWeight: 500,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={countsAsCheckin}
              onChange={(e) => setCountsAsCheckin(e.target.checked)}
              disabled={isSubmitting}
              style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
            />
            <span>Registrar como check-in (+10 pts)</span>
          </label>
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
          style={{ width: 'auto', padding: '0.45rem 1.15rem', fontSize: '0.85rem', gap: '0.35rem' }}
        >
          <Send size={14} />
          <span>{isSubmitting ? 'Postando...' : 'Postar'}</span>
        </button>
      </div>
    </form>
  );
};

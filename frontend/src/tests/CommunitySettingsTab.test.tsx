import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { CommunitySettingsTab } from '../components/CommunitySettingsTab';
import { communityService } from '../services/communityService';
import { mediaService } from '../services/mediaService';
import { Community } from '../types/community';

vi.mock('../services/communityService', () => ({
  communityService: {
    updateCommunity: vi.fn(),
    uploadCommunityPhoto: vi.fn(),
    uploadCommunityBanner: vi.fn(),
  },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    validateImageFile: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

const baseCommunity: Community = {
  id: 'comm-1',
  name: 'Grupo de Cálculo',
  description: 'Resolução semanal de listas',
  imageUrl: 'https://example.com/community-photo.webp',
  bannerUrl: 'https://example.com/community-banner.webp',
  visibility: 'PUBLIC',
  ownerId: 'owner-1',
  rankingType: 'WEEKLY',
  timezone: 'America/Sao_Paulo',
  membersCount: 12,
  currentUserRole: 'OWNER',
  createdAt: '2026-11-01T10:00:00Z',
};

describe('CommunitySettingsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn((file: Blob | MediaSource) => {
      if (file instanceof File) {
        return `blob:${file.name}`;
      }
      return 'blob:mock-preview';
    });
    URL.revokeObjectURL = vi.fn();
  });

  afterAll(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders current community info, photo, and banner', () => {
    const onUpdated = vi.fn();
    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    expect(screen.getByText('Configurações da Comunidade')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome *')).toHaveValue('Grupo de Cálculo');
    expect(screen.getByLabelText('Descrição')).toHaveValue('Resolução semanal de listas');
    expect(screen.getByLabelText('Fuso Horário')).toHaveValue('America/Sao_Paulo');
    expect(screen.getByLabelText('Tipo de Ranking')).toHaveValue('WEEKLY');

    expect(screen.getByRole('button', { name: /Pública/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Privada/i })).toHaveAttribute('aria-pressed', 'false');

    const photoImg = screen.getByAltText('Prévia da foto de Grupo de Cálculo') as HTMLImageElement;
    expect(photoImg).toHaveAttribute('src', 'https://example.com/community-photo.webp');

    const bannerImg = screen.getByAltText('Prévia do banner de Grupo de Cálculo') as HTMLImageElement;
    expect(bannerImg).toHaveAttribute('src', 'https://example.com/community-banner.webp');
  });

  it('edits fields, toggles visibility PUBLIC <-> PRIVATE, submits update, calls onUpdated and shows status banner', async () => {
    const onUpdated = vi.fn();
    const updatedCommunity: Community = {
      ...baseCommunity,
      name: 'Cálculo Avançado',
      description: 'Integrais e séries de Fourier',
      timezone: 'UTC',
      rankingType: 'MONTHLY',
      visibility: 'PRIVATE',
    };
    vi.mocked(communityService.updateCommunity).mockResolvedValue(updatedCommunity);

    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    fireEvent.change(screen.getByLabelText('Nome *'), { target: { value: '  Cálculo Avançado  ' } });
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Integrais e séries de Fourier' } });
    fireEvent.change(screen.getByLabelText('Fuso Horário'), { target: { value: 'UTC' } });
    fireEvent.change(screen.getByLabelText('Tipo de Ranking'), { target: { value: 'MONTHLY' } });

    const publicBtn = screen.getByRole('button', { name: /Pública/i });
    const privateBtn = screen.getByRole('button', { name: /Privada/i });

    fireEvent.click(privateBtn);
    expect(privateBtn).toHaveAttribute('aria-pressed', 'true');
    expect(publicBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(publicBtn);
    expect(publicBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(privateBtn);
    expect(privateBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => {
      expect(communityService.updateCommunity).toHaveBeenCalledWith('comm-1', {
        name: 'Cálculo Avançado',
        description: 'Integrais e séries de Fourier',
        visibility: 'PRIVATE',
        timezone: 'UTC',
        rankingType: 'MONTHLY',
      });
      expect(onUpdated).toHaveBeenCalledWith(updatedCommunity);
      const statusBanner = screen.getByRole('status');
      expect(statusBanner).toHaveTextContent('Configurações da comunidade atualizadas com sucesso!');
    });
  });

  it('validates and uploads photo and banner in order before updating community', async () => {
    const onUpdated = vi.fn();
    const photoFile = new File(['photo-bytes'], 'cover.png', { type: 'image/png' });
    const bannerFile = new File(['banner-bytes'], 'banner.jpg', { type: 'image/jpeg' });

    vi.mocked(mediaService.uploadImage)
      .mockResolvedValueOnce({
        id: 'media-cover-1',
        ownerId: 'owner-1',
        purpose: 'COMMUNITY_COVER',
        status: 'CONFIRMED',
        storageKey: 'uploads/cover.webp',
        url: 'https://cdn.example.com/cover.webp',
      })
      .mockResolvedValueOnce({
        id: 'media-banner-1',
        ownerId: 'owner-1',
        purpose: 'COMMUNITY_BANNER',
        status: 'CONFIRMED',
        storageKey: 'uploads/banner.webp',
        url: 'https://cdn.example.com/banner.webp',
      });

    const updatedCommunity: Community = {
      ...baseCommunity,
      imageUrl: 'https://cdn.example.com/cover.webp',
      bannerUrl: 'https://cdn.example.com/banner.webp',
    };
    vi.mocked(communityService.uploadCommunityPhoto).mockResolvedValue({
      ...baseCommunity,
      imageUrl: 'https://cdn.example.com/cover.webp',
    });
    vi.mocked(communityService.uploadCommunityBanner).mockResolvedValue(updatedCommunity);
    vi.mocked(communityService.updateCommunity).mockResolvedValue(updatedCommunity);

    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    const photoInput = screen.getByLabelText('Selecionar foto da comunidade') as HTMLInputElement;
    const bannerInput = screen.getByLabelText('Selecionar banner da comunidade') as HTMLInputElement;

    fireEvent.change(photoInput, { target: { files: [photoFile] } });
    fireEvent.change(bannerInput, { target: { files: [bannerFile] } });

    expect(mediaService.validateImageFile).toHaveBeenCalledWith(photoFile);
    expect(mediaService.validateImageFile).toHaveBeenCalledWith(bannerFile);
    expect(URL.createObjectURL).toHaveBeenCalledWith(photoFile);
    expect(URL.createObjectURL).toHaveBeenCalledWith(bannerFile);

    expect(screen.getByAltText('Prévia da foto de Grupo de Cálculo')).toHaveAttribute('src', 'blob:cover.png');
    expect(screen.getByAltText('Prévia do banner de Grupo de Cálculo')).toHaveAttribute('src', 'blob:banner.jpg');

    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => {
      expect(mediaService.uploadImage).toHaveBeenNthCalledWith(1, photoFile, 'COMMUNITY_COVER', 'comm-1');
      expect(communityService.uploadCommunityPhoto).toHaveBeenCalledWith('comm-1', 'media-cover-1');
      expect(mediaService.uploadImage).toHaveBeenNthCalledWith(2, bannerFile, 'COMMUNITY_BANNER', 'comm-1');
      expect(communityService.uploadCommunityBanner).toHaveBeenCalledWith('comm-1', 'media-banner-1');
      expect(communityService.updateCommunity).toHaveBeenCalledWith('comm-1', {
        name: 'Grupo de Cálculo',
        description: 'Resolução semanal de listas',
        visibility: 'PUBLIC',
        timezone: 'America/Sao_Paulo',
        rankingType: 'WEEKLY',
      });
      expect(onUpdated).toHaveBeenCalledWith(updatedCommunity);
      expect(screen.getByRole('status')).toHaveTextContent('Configurações da comunidade atualizadas com sucesso!');
    });

    const uploadPhotoCallOrder = vi.mocked(mediaService.uploadImage).mock.invocationCallOrder[0];
    const savePhotoCallOrder = vi.mocked(communityService.uploadCommunityPhoto).mock.invocationCallOrder[0];
    const uploadBannerCallOrder = vi.mocked(mediaService.uploadImage).mock.invocationCallOrder[1];
    const saveBannerCallOrder = vi.mocked(communityService.uploadCommunityBanner).mock.invocationCallOrder[0];
    const updateCommunityCallOrder = vi.mocked(communityService.updateCommunity).mock.invocationCallOrder[0];

    expect(uploadPhotoCallOrder).toBeLessThan(savePhotoCallOrder);
    expect(savePhotoCallOrder).toBeLessThan(uploadBannerCallOrder);
    expect(uploadBannerCallOrder).toBeLessThan(saveBannerCallOrder);
    expect(saveBannerCallOrder).toBeLessThan(updateCommunityCallOrder);
  });

  it('removes photo and banner and sends removeImage and removeBanner flags on submit', async () => {
    const onUpdated = vi.fn();
    const updatedCommunity: Community = {
      ...baseCommunity,
      imageUrl: null,
      bannerUrl: null,
    };
    vi.mocked(communityService.updateCommunity).mockResolvedValue(updatedCommunity);

    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    fireEvent.click(screen.getByRole('button', { name: /Remover foto/i }));
    fireEvent.click(screen.getByRole('button', { name: /Remover banner/i }));

    expect(screen.queryByAltText('Prévia da foto de Grupo de Cálculo')).not.toBeInTheDocument();
    expect(screen.queryByAltText('Prévia do banner de Grupo de Cálculo')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum banner definido')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => {
      expect(communityService.updateCommunity).toHaveBeenCalledWith('comm-1', {
        name: 'Grupo de Cálculo',
        description: 'Resolução semanal de listas',
        visibility: 'PUBLIC',
        timezone: 'America/Sao_Paulo',
        rankingType: 'WEEKLY',
        removeImage: true,
        removeBanner: true,
      });
      expect(onUpdated).toHaveBeenCalledWith(updatedCommunity);
    });
  });

  it('displays error alert when mediaService.validateImageFile throws', () => {
    const onUpdated = vi.fn();
    vi.mocked(mediaService.validateImageFile).mockImplementation(() => {
      throw new Error('Formato inválido. Anexe uma imagem JPEG, PNG ou WebP.');
    });

    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    const invalidFile = new File(['bad'], 'notes.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Selecionar foto da comunidade'), {
      target: { files: [invalidFile] },
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Formato inválido. Anexe uma imagem JPEG, PNG ou WebP.');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('displays error alert when communityService.updateCommunity fails', async () => {
    const onUpdated = vi.fn();
    vi.mocked(communityService.updateCommunity).mockRejectedValue({
      response: { data: { message: 'Permissão negada para editar esta comunidade.' } },
    });

    render(<CommunitySettingsTab community={baseCommunity} onUpdated={onUpdated} />);

    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Permissão negada para editar esta comunidade.');
    });

    expect(onUpdated).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditProfileModal } from '../components/EditProfileModal';
import { mediaService } from '../services/mediaService';
import { userService } from '../services/userService';
import { User } from '../types/auth';

vi.mock('../services/mediaService', () => ({
  mediaService: {
    validateImageFile: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

vi.mock('../services/userService', () => ({
  userService: {
    updateProfile: vi.fn(),
    uploadAvatar: vi.fn(),
    uploadBanner: vi.fn(),
  },
}));

const baseUser: User = {
  id: 'user-1',
  username: 'ana_studying',
  name: 'Ana Souza',
  email: 'ana@usp.br',
  status: 'ACTIVE',
  bannerUrl: 'https://cdn.example.com/banner.webp',
  avatarUrl: 'https://cdn.example.com/avatar.webp',
  institution: 'USP',
  course: 'Computação',
  studyGoal: 'Mestrado',
  bio: 'Estudando algoritmos',
  lifetimePoints: 100,
  createdAt: '2026-10-01T10:00:00Z',
};

describe('EditProfileModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('removes existing banner when Remover Banner is clicked and saved', async () => {
    const onClose = vi.fn();
    const onSaved = vi.fn();
    const updatedUser: User = { ...baseUser, bannerUrl: null };
    vi.mocked(userService.updateProfile).mockResolvedValue(updatedUser);

    render(
      <EditProfileModal
        isOpen={true}
        user={baseUser}
        onClose={onClose}
        onSaved={onSaved}
      />
    );

    expect(screen.getByAltText('Pré-visualização do banner')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Remover Banner/i }));
    expect(screen.queryByAltText('Pré-visualização do banner')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => {
      expect(userService.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Ana Souza',
          removeBanner: true,
        })
      );
      expect(onSaved).toHaveBeenCalledWith(updatedUser);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('closes on Escape key and backdrop click', () => {
    const onClose = vi.fn();
    render(
      <EditProfileModal
        isOpen={true}
        user={baseUser}
        onClose={onClose}
        onSaved={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog', { name: 'Editar Perfil' });
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows validation error when name is blank', async () => {
    render(
      <EditProfileModal
        isOpen={true}
        user={baseUser}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const nameInput = screen.getByDisplayValue('Ana Souza');
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.submit(nameInput.closest('form')!);

    expect(screen.getByText('O nome é obrigatório.')).toBeInTheDocument();
    expect(userService.updateProfile).not.toHaveBeenCalled();
  });

  it('shows error when invalid banner file is selected', () => {
    vi.mocked(mediaService.validateImageFile).mockImplementation(() => {
      throw new Error('Formato inválido.');
    });

    render(
      <EditProfileModal
        isOpen={true}
        user={baseUser}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const bannerInput = screen.getByLabelText('Selecionar banner do perfil') as HTMLInputElement;
    const badFile = new File(['bad'], 'bad.gif', { type: 'image/gif' });
    fireEvent.change(bannerInput, { target: { files: [badFile] } });

    expect(screen.getByText('Formato inválido.')).toBeInTheDocument();
  });
});

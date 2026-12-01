import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfilePage } from '../pages/ProfilePage';
import { userService } from '../services/userService';
import { mediaService } from '../services/mediaService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { User } from '../types/auth';

vi.mock('../services/userService', () => ({
  userService: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    uploadAvatar: vi.fn(),
    uploadBanner: vi.fn(),
    getUserStreak: vi.fn(),
    getUserBadges: vi.fn(),
    getUserCheckins: vi.fn(),
  },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    validateImageFile: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

vi.mock('../services/followService', () => ({
  followService: {
    getPendingRequests: vi.fn().mockResolvedValue([]),
    getFollowStatus: vi.fn(),
  },
}));

const mockUser: User = {
  id: 'user-profile-test',
  username: 'mariana_silva',
  name: 'Mariana Silva',
  email: 'mariana@usp.br',
  status: 'ACTIVE',
  bio: 'Estudante de Engenharia Mecatrônica',
  institution: 'USP',
  course: 'Engenharia',
  studyGoal: 'Estágio no exterior',
  lifetimePoints: 120,
  currentPoints: 120,
  activeCommunitiesCount: 3,
  checkinsCount: 12,
  currentStreak: 5,
  longestStreak: 14,
  createdAt: '2026-10-01T10:00:00Z',
  badges: [
    {
      badgeId: 'badge-1',
      name: 'Primeiro Estudo',
      description: 'Completou o primeiro check-in de estudo',
      awardedAt: '2026-10-02T10:00:00Z',
    },
  ],
};

const mockAuthContext: AuthContextType = {
  user: mockUser,
  isAuthenticated: true,
  isLoading: false,
  error: null,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateUser: vi.fn(),
  clearError: vi.fn(),
};

const renderComponent = () => {
  return render(
    <BrowserRouter>
      <AuthContext.Provider value={mockAuthContext}>
        <ProfilePage />
      </AuthContext.Provider>
    </BrowserRouter>
  );
};

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders user profile with stats and badges', async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(mockUser);

    renderComponent();

    // print screen debug
    await waitFor(() => {
      expect(screen.queryByText('Carregando dados do perfil...')).not.toBeInTheDocument();
    });

    expect(screen.getAllByText('Mariana Silva').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('@mariana_silva').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Estudante de Engenharia Mecatrônica')).toBeInTheDocument();
    expect(screen.getByText('Total vitalício: 120 pts')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Maior sequência: 14 dias')).toBeInTheDocument();
    expect(screen.getByText('Primeiro Estudo')).toBeInTheDocument();
  });

  it('opens EditProfileModal on Editar Perfil click, updates profile and saves changes', async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(mockUser);
    const updatedUser: User = {
      ...mockUser,
      name: 'Mariana Silva Santos',
      bio: 'Engenheira e pesquisadora em robótica',
    };
    vi.mocked(userService.updateProfile).mockResolvedValue(updatedUser);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Editar Perfil')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Editar Perfil'));

    const dialog = screen.getByRole('dialog', { name: 'Editar Perfil' });
    expect(dialog).toBeInTheDocument();

    const nameInput = screen.getByDisplayValue('Mariana Silva');
    fireEvent.change(nameInput, { target: { value: 'Mariana Silva Santos' } });

    const bioInput = screen.getByDisplayValue('Estudante de Engenharia Mecatrônica');
    fireEvent.change(bioInput, { target: { value: 'Engenheira e pesquisadora em robótica' } });

    fireEvent.click(screen.getByText('Salvar Alterações'));

    await waitFor(() => {
      expect(userService.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Mariana Silva Santos',
          bio: 'Engenheira e pesquisadora em robótica',
        })
      );
      expect(mockAuthContext.updateUser).toHaveBeenCalledWith(updatedUser);
      expect(screen.getByText('Perfil atualizado com sucesso!')).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Editar Perfil' })).not.toBeInTheDocument();
    });
  });

  it('uploads avatar and banner inside EditProfileModal when saving', async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(mockUser);
    vi.mocked(mediaService.uploadImage)
      .mockResolvedValueOnce({
        id: 'media-123',
        ownerId: mockUser.id,
        purpose: 'AVATAR',
        status: 'CONFIRMED',
        storageKey: 'uploads/avatar/user/avatar.png',
        url: 'http://localhost:9000/studywithus-media/uploads/avatar/user/avatar.png',
      })
      .mockResolvedValueOnce({
        id: 'media-banner-456',
        ownerId: mockUser.id,
        purpose: 'USER_BANNER',
        status: 'CONFIRMED',
        storageKey: 'uploads/user-banner/user/banner.png',
        url: 'http://localhost:9000/studywithus-media/uploads/user-banner/user/banner.png',
      });

    const updatedWithMedia: User = {
      ...mockUser,
      avatarUrl: 'http://localhost:9000/studywithus-media/uploads/avatar/user/avatar.png',
      bannerUrl: 'http://localhost:9000/studywithus-media/uploads/user-banner/user/banner.png',
    };
    vi.mocked(userService.uploadAvatar).mockResolvedValue(updatedWithMedia);
    vi.mocked(userService.uploadBanner).mockResolvedValue(updatedWithMedia);
    vi.mocked(userService.updateProfile).mockResolvedValue(updatedWithMedia);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Editar Perfil')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Editar Perfil'));

    const avatarInput = screen.getByLabelText('Selecionar foto de perfil') as HTMLInputElement;
    const avatarFile = new File(['dummy-png'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(avatarInput, { target: { files: [avatarFile] } });

    const bannerInput = screen.getByLabelText('Selecionar banner do perfil') as HTMLInputElement;
    const bannerFile = new File(['dummy-banner'], 'banner.png', { type: 'image/png' });
    fireEvent.change(bannerInput, { target: { files: [bannerFile] } });

    fireEvent.click(screen.getByText('Salvar Alterações'));

    await waitFor(() => {
      expect(mediaService.uploadImage).toHaveBeenCalledWith(avatarFile, 'AVATAR');
      expect(userService.uploadAvatar).toHaveBeenCalledWith('media-123');
      expect(mediaService.uploadImage).toHaveBeenCalledWith(bannerFile, 'USER_BANNER');
      expect(userService.uploadBanner).toHaveBeenCalledWith('media-banner-456');
      expect(mockAuthContext.updateUser).toHaveBeenCalledWith(updatedWithMedia);
      expect(screen.getByText('Perfil atualizado com sucesso!')).toBeInTheDocument();
    });
  });

  it('renders custom banner and opens/closes ImageLightboxModal for banner and avatar', async () => {
    const userWithMedia: User = {
      ...mockUser,
      avatarUrl: 'https://cdn.example.com/avatar.webp',
      bannerUrl: 'https://cdn.example.com/banner.webp',
    };
    vi.mocked(userService.getProfile).mockResolvedValue(userWithMedia);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByAltText('Banner de Mariana Silva')).toBeInTheDocument();
    });

    const bannerImg = screen.getByAltText('Banner de Mariana Silva') as HTMLImageElement;
    expect(bannerImg).toHaveAttribute('src', 'https://cdn.example.com/banner.webp');

    // Open banner lightbox
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar banner do perfil' }));
    const bannerDialog = screen.getByRole('dialog', { name: 'Banner de Mariana Silva' });
    expect(bannerDialog).toBeInTheDocument();

    // Click outside (backdrop) closes lightbox
    fireEvent.click(bannerDialog);
    expect(screen.queryByRole('dialog', { name: 'Banner de Mariana Silva' })).not.toBeInTheDocument();

    // Open avatar lightbox
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto de perfil' }));
    const avatarDialog = screen.getByRole('dialog', { name: 'Mariana Silva' });
    expect(avatarDialog).toBeInTheDocument();

    // Click outside closes lightbox
    fireEvent.click(avatarDialog);
    expect(screen.queryByRole('dialog', { name: 'Mariana Silva' })).not.toBeInTheDocument();
  });

  it('renders standalone posts on profile with Post pessoal badge and CommentSection', async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(mockUser);
    vi.mocked(userService.getUserCheckins).mockResolvedValue([
      {
        id: 'profile-standalone-1',
        userId: mockUser.id,
        authorUsername: mockUser.username,
        authorName: mockUser.name,
        communityId: null,
        communityName: null,
        caption: 'Post pessoal de estudo no perfil!',
        mediaKeys: ['uploads/checkin/notes.webp'],
        mediaUrls: ['http://localhost:9000/uploads/checkin/notes.webp'],
        commentsCount: 3,
        likesCount: 7,
        likedByCurrentUser: true,
        createdAt: '2026-11-04T15:00:00Z',
      },
    ]);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Publicações de Estudo')).toBeInTheDocument();
      expect(screen.getByText('Post pessoal de estudo no perfil!')).toBeInTheDocument();
      expect(screen.getByText('Post pessoal')).toBeInTheDocument();
    });

    const img = screen.getByAltText('Foto da publicação 1') as HTMLImageElement;
    expect(img).toHaveAttribute('src', 'http://localhost:9000/uploads/checkin/notes.webp');
    expect(screen.getByText('7 curtidas')).toBeInTheDocument();
  });
});

import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserSearchBar } from '../components/UserSearchBar';
import { userService } from '../services/userService';
import { communityService } from '../services/communityService';
import { AuthContext, AuthContextType } from '../context/AuthContext';
import { User } from '../types/auth';

vi.mock('../services/userService', () => ({
  userService: {
    searchUsers: vi.fn(),
  },
}));

vi.mock('../services/communityService', () => ({
  communityService: {
    listCommunities: vi.fn(),
  },
}));

const mockCurrentUser: User = {
  id: 'current-user-1',
  username: 'current_user',
  name: 'Current User',
  email: 'current@usp.br',
  status: 'ACTIVE',
  lifetimePoints: 50,
  createdAt: '2026-10-01T10:00:00Z',
};

const mockAuthContext: AuthContextType = {
  user: mockCurrentUser,
  isAuthenticated: true,
  isLoading: false,
  error: null,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateUser: vi.fn(),
  clearError: vi.fn(),
};

const renderSearchBar = () => {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthContext.Provider value={mockAuthContext}>
        <UserSearchBar />
        <Routes>
          <Route path="/" element={<div>Home</div>} />
          <Route path="/profile/:userId" element={<div>Viewed User Profile</div>} />
          <Route path="/profile" element={<div>Own Profile</div>} />
          <Route path="/communities/:id" element={<div>Community Detail</div>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('UserSearchBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(communityService.listCommunities).mockResolvedValue({
      content: [],
      page: 0,
      size: 5,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
  });

  it('searches both profiles and communities and displays both sections', async () => {
    vi.mocked(userService.searchUsers).mockResolvedValue([
      {
        id: 'user-ra-1',
        username: 'rafael_m',
        name: 'Rafael Mendes',
        avatarUrl: null,
        isPrivate: false,
      },
      {
        id: 'user-ra-2',
        username: 'raquel_s',
        name: 'Raquel Souza',
        avatarUrl: null,
        isPrivate: true,
      },
    ]);

    vi.mocked(communityService.listCommunities).mockResolvedValue({
      content: [
        {
          id: 'comm-ra-1',
          name: 'Raciocínio Lógico',
          visibility: 'PUBLIC',
          ownerId: 'user-ra-1',
          rankingType: 'WEEKLY',
          timezone: 'UTC',
          membersCount: 15,
          createdAt: '2026-10-01T10:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderSearchBar();

    const input = screen.getByLabelText('Buscar perfis ou comunidades');
    fireEvent.change(input, { target: { value: 'Ra' } });

    await waitFor(() => {
      expect(userService.searchUsers).toHaveBeenCalledWith('Ra');
      expect(communityService.listCommunities).toHaveBeenCalledWith({
        search: 'Ra',
        page: 0,
        size: 5,
      });
      expect(screen.getByText('Comunidades')).toBeInTheDocument();
      expect(screen.getByText('Raciocínio Lógico')).toBeInTheDocument();
      expect(screen.getByText('Perfis')).toBeInTheDocument();
      expect(screen.getByText('Rafael Mendes')).toBeInTheDocument();
      expect(screen.getByText('@rafael_m')).toBeInTheDocument();
      expect(screen.getByText('Raquel Souza')).toBeInTheDocument();
      expect(screen.getByText('@raquel_s')).toBeInTheDocument();
      expect(screen.getByLabelText('Perfil privado')).toBeInTheDocument();
    });
  });

  it('navigates to /profile/:id when clicking a profile result', async () => {
    vi.mocked(userService.searchUsers).mockResolvedValue([
      {
        id: 'user-ra-1',
        username: 'rafael_m',
        name: 'Rafael Mendes',
        avatarUrl: null,
        isPrivate: false,
      },
    ]);

    renderSearchBar();

    const input = screen.getByLabelText('Buscar perfis ou comunidades');
    fireEvent.change(input, { target: { value: '@raf' } });

    await waitFor(() => {
      expect(screen.getByText('Rafael Mendes')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Rafael Mendes'));

    await waitFor(() => {
      expect(screen.getByText('Viewed User Profile')).toBeInTheDocument();
    });
  });

  it('navigates to /communities/:id when clicking a community result', async () => {
    vi.mocked(userService.searchUsers).mockResolvedValue([]);
    vi.mocked(communityService.listCommunities).mockResolvedValue({
      content: [
        {
          id: 'comm-1',
          name: 'Física Quântica',
          visibility: 'PRIVATE',
          ownerId: 'user-1',
          rankingType: 'WEEKLY',
          timezone: 'UTC',
          membersCount: 7,
          createdAt: '2026-10-01T10:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    renderSearchBar();

    const input = screen.getByLabelText('Buscar perfis ou comunidades');
    fireEvent.change(input, { target: { value: 'Física' } });

    await waitFor(() => {
      expect(screen.getByText('Física Quântica')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Física Quântica'));

    await waitFor(() => {
      expect(screen.getByText('Community Detail')).toBeInTheDocument();
    });
  });

  it('shows empty state when neither profiles nor communities match the query', async () => {
    vi.mocked(userService.searchUsers).mockResolvedValue([]);

    renderSearchBar();

    const input = screen.getByLabelText('Buscar perfis ou comunidades');
    fireEvent.change(input, { target: { value: 'ZzzNaoExiste' } });

    await waitFor(() => {
      expect(userService.searchUsers).toHaveBeenCalledWith('ZzzNaoExiste');
      expect(communityService.listCommunities).toHaveBeenCalledWith({
        search: 'ZzzNaoExiste',
        page: 0,
        size: 5,
      });
      expect(screen.getByText('Nenhum perfil ou comunidade encontrado.')).toBeInTheDocument();
    });
  });
});

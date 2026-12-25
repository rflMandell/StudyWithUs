import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Checkin, Community, User } from '@studywithus/shared/types';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { getComments } from '@/services/commentService';
import {
  getCommunityById,
  getPostById,
  getUserByUsernameOrId,
  joinCommunity,
  ResourceNotFoundError,
} from '@/services/resourceService';
import { ThemeProvider } from '@/theme';

import CommunityDetailScreen from '../../app/communities/[id]';
import PostDetailScreen from '../../app/posts/[postId]';
import UserProfileScreen from '../../app/u/[username]';

jest.mock('@/services/commentService', () => {
  const actual = jest.requireActual<typeof import('@/services/commentService')>(
    '@/services/commentService',
  );
  return {
    ...actual,
    getComments: jest.fn(),
  };
});

jest.mock('@/services/resourceService', () => {
  const actual = jest.requireActual<typeof import('@/services/resourceService')>(
    '@/services/resourceService',
  );
  return {
    ...actual,
    getPostById: jest.fn(),
    getUserByUsernameOrId: jest.fn(),
    getCommunityById: jest.fn(),
    joinCommunity: jest.fn(),
  };
});

const mockedGetComments = jest.mocked(getComments);
const mockedGetPostById = jest.mocked(getPostById);
const mockedGetUserByUsernameOrId = jest.mocked(getUserByUsernameOrId);
const mockedGetCommunityById = jest.mocked(getCommunityById);
const mockedJoinCommunity = jest.mocked(joinCommunity);
const mockedUseLocalSearchParams = jest.mocked(useLocalSearchParams);
const mockedUseRouter = jest.mocked(useRouter);

const BASE_USER: User = {
  id: 'user-self-1',
  username: 'rafael.m',
  name: 'Rafael Mandel',
  email: 'rafael@studywithus.app',
  status: 'ACTIVE',
  lifetimePoints: 1450,
  currentStreak: 12,
  totalXp: 3200,
  level: 7,
  createdAt: '2025-01-01T00:00:00.000Z',
};

function createAuthValue(user: User | null = BASE_USER): AuthContextValue {
  return {
    user,
    status: user ? 'authenticated' : 'unauthenticated',
    isLoading: false,
    isAuthenticated: user !== null,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

function renderWithProviders(
  ui: React.ReactElement,
  authValue: AuthContextValue = createAuthValue(),
) {
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

const SAMPLE_POST: Checkin = {
  id: 'post-123',
  userId: 'user-ana',
  communityId: 'comm-calculo',
  caption: 'Resolvi todos os exercícios de integrais hoje!',
  likesCount: 15,
  commentsCount: 4,
  likedByCurrentUser: true,
  countsAsCheckin: true,
  createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  authorName: 'Ana Silva',
  authorUsername: 'ana.silva',
  authorLevel: 5,
  authorTitle: 'Persistente',
  communityName: 'Cálculo I',
};

const SAMPLE_COMMUNITY: Community = {
  id: 'comm-1',
  name: 'Maratona ENEM',
  description: 'Grupo focado em simulados semanais.',
  visibility: 'PUBLIC',
  ownerId: 'user-owner',
  rankingType: 'WEEKLY',
  timezone: 'America/Sao_Paulo',
  membersCount: 42,
  currentUserRole: null,
  createdAt: '2025-01-10T00:00:00.000Z',
};

describe('DeepLinkScreens', () => {
  const mockPush = jest.fn();
  const mockReplace = jest.fn();
  const mockBack = jest.fn();
  const mockCanGoBack = jest.fn(() => true);

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
      canGoBack: mockCanGoBack,
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedGetComments.mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      totalElements: 4,
      totalPages: 1,
      hasNext: false,
    });
  });

  describe('PostDetailScreen (/posts/[postId])', () => {
    it('renders post details, navigates to community pill, and shows focused comment banner', async () => {
      mockedUseLocalSearchParams.mockReturnValue({
        postId: 'post-123',
        commentId: 'c9',
      });
      mockedGetPostById.mockResolvedValue(SAMPLE_POST);

      const { getByTestId, getByText } = renderWithProviders(<PostDetailScreen />);

      await waitFor(() => {
        expect(getByText('Ana Silva')).toBeTruthy();
      });

      expect(getByText('@ana.silva')).toBeTruthy();
      expect(getByText('Resolvi todos os exercícios de integrais hoje!')).toBeTruthy();
      expect(getByText('15 curtidas')).toBeTruthy();
      expect(getByText('4 comentários')).toBeTruthy();
      expect(getByTestId('focused-comment-banner')).toBeTruthy();
      expect(getByText('Comentário em destaque')).toBeTruthy();
      expect(getByText('Link direto para o comentário #c9')).toBeTruthy();

      fireEvent.press(getByTestId('community-pill'));
      expect(mockPush).toHaveBeenCalledWith('/communities/comm-calculo');
    });

    it('shows 404 error state and retries loading when retry button is pressed', async () => {
      mockedUseLocalSearchParams.mockReturnValue({ postId: 'missing-post' });
      mockedGetPostById
        .mockRejectedValueOnce(new ResourceNotFoundError('POST_NOT_FOUND', 'Não encontrado.'))
        .mockResolvedValueOnce(SAMPLE_POST);

      const { getByTestId, getByText } = renderWithProviders(<PostDetailScreen />);

      await waitFor(() => {
        expect(getByText('Publicação não encontrada')).toBeTruthy();
      });

      fireEvent.press(getByTestId('retry-button'));

      await waitFor(() => {
        expect(getByText('Ana Silva')).toBeTruthy();
      });
      expect(mockedGetPostById).toHaveBeenCalledTimes(2);
    });
  });

  describe('UserProfileScreen (/u/[username])', () => {
    it('resolves profile by username, shows private badge and formatted stats', async () => {
      const privateUser: User = {
        id: 'user-ana-2',
        username: 'ana.silva',
        name: 'Ana Silva',
        email: 'ana@studywithus.app',
        status: 'ACTIVE',
        isPrivate: true,
        lifetimePoints: 2340,
        currentStreak: 9,
        totalXp: 1800,
        level: 6,
        createdAt: '2025-02-01T00:00:00.000Z',
      };

      mockedUseLocalSearchParams.mockReturnValue({ username: 'ana.silva' });
      mockedGetUserByUsernameOrId.mockResolvedValue(privateUser);

      const { getByText, queryByText } = renderWithProviders(<UserProfileScreen />);

      await waitFor(() => {
        expect(getByText('Ana Silva')).toBeTruthy();
      });

      expect(mockedGetUserByUsernameOrId).toHaveBeenCalledWith('ana.silva', BASE_USER);
      expect(getByText('@ana.silva')).toBeTruthy();
      expect(getByText('Conta privada')).toBeTruthy();
      expect(queryByText('Seu perfil')).toBeNull();
      expect(getByText(formatStreak(9))).toBeTruthy();
      expect(getByText(formatPoints(2340))).toBeTruthy();
      expect(getByText(formatXp(1800))).toBeTruthy();
    });

    it('resolves profile by UUID and shows "Seu perfil" when viewing own account', async () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';
      const selfUser: User = {
        ...BASE_USER,
        id: uuid,
      };

      mockedUseLocalSearchParams.mockReturnValue({ username: uuid });
      mockedGetUserByUsernameOrId.mockResolvedValue(selfUser);

      const { getByText } = renderWithProviders(
        <UserProfileScreen />,
        createAuthValue(selfUser),
      );

      await waitFor(() => {
        expect(getByText('Rafael Mandel')).toBeTruthy();
      });

      expect(mockedGetUserByUsernameOrId).toHaveBeenCalledWith(uuid, selfUser);
      expect(getByText('Seu perfil')).toBeTruthy();
      expect(getByText(formatStreak(12))).toBeTruthy();
      expect(getByText(formatPoints(1450))).toBeTruthy();
      expect(getByText(formatXp(3200))).toBeTruthy();
    });

    it('shows 404 error state when user is not found', async () => {
      mockedUseLocalSearchParams.mockReturnValue({ username: 'nao.existe' });
      mockedGetUserByUsernameOrId.mockRejectedValue(
        new ResourceNotFoundError('USER_NOT_FOUND', 'Usuário não encontrado.'),
      );

      const { getByText, getByTestId } = renderWithProviders(<UserProfileScreen />);

      await waitFor(() => {
        expect(getByText('Usuário não encontrado')).toBeTruthy();
      });
      expect(getByTestId('retry-button')).toBeTruthy();
    });
  });

  describe('CommunityDetailScreen (/communities/[id])', () => {
    it('renders community details, invite banner, and joins community successfully', async () => {
      mockedUseLocalSearchParams.mockReturnValue({
        id: 'comm-1',
        invite: 'XYZ123',
      });
      mockedGetCommunityById
        .mockResolvedValueOnce(SAMPLE_COMMUNITY)
        .mockResolvedValueOnce({
          ...SAMPLE_COMMUNITY,
          membersCount: 43,
          currentUserRole: 'MEMBER',
        });
      mockedJoinCommunity.mockResolvedValue(undefined);

      const { getByTestId, getByText, queryByTestId } = renderWithProviders(
        <CommunityDetailScreen />,
      );

      await waitFor(() => {
        expect(getByText('Maratona ENEM')).toBeTruthy();
      });

      expect(getByText('Grupo focado em simulados semanais.')).toBeTruthy();
      expect(getByText('42 membros')).toBeTruthy();
      expect(getByTestId('invite-banner')).toBeTruthy();
      expect(getByText('Você foi convidado para esta comunidade')).toBeTruthy();
      expect(getByText('Código de convite: XYZ123')).toBeTruthy();

      fireEvent.press(getByTestId('join-community-button'));

      await waitFor(() => {
        expect(mockedJoinCommunity).toHaveBeenCalledWith('comm-1');
        expect(getByText('Você entrou na comunidade!')).toBeTruthy();
        expect(getByText('Membro')).toBeTruthy();
      });

      expect(queryByTestId('join-community-button')).toBeNull();
    });

    it('shows 404 error state when community is not found', async () => {
      mockedUseLocalSearchParams.mockReturnValue({ id: 'missing-comm' });
      mockedGetCommunityById.mockRejectedValue(
        new ResourceNotFoundError('COMMUNITY_NOT_FOUND', 'Comunidade não encontrada.'),
      );

      const { getByText, getByTestId } = renderWithProviders(<CommunityDetailScreen />);

      await waitFor(() => {
        expect(getByText('Comunidade não encontrada')).toBeTruthy();
      });
      expect(getByTestId('retry-button')).toBeTruthy();
    });
  });
});

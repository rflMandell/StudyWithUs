import React from 'react';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { FeedItem, FollowRequestItem, User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  acceptFollowRequest,
  followUser,
  getFollowStatus,
  getPendingFollowRequests,
  rejectFollowRequest,
  unfollowUser,
} from '@/services/followService';
import { getUserByUsernameOrId } from '@/services/resourceService';
import {
  getUserCheckins,
  updateUserProfile,
  uploadUserAvatar,
  uploadUserBanner,
} from '@/services/userAccountService';
import { ThemeProvider } from '@/theme';

import ProfileScreen from '../../app/(tabs)/profile';
import UserProfileScreen from '../../app/u/[username]';

jest.mock('@/services/followService', () => ({
  followUser: jest.fn(),
  unfollowUser: jest.fn(),
  getFollowStatus: jest.fn(),
  getPendingFollowRequests: jest.fn(),
  acceptFollowRequest: jest.fn(),
  rejectFollowRequest: jest.fn(),
  searchUsers: jest.fn(),
}));

jest.mock('@/services/userAccountService', () => ({
  updateUserProfile: jest.fn(),
  uploadUserAvatar: jest.fn(),
  uploadUserBanner: jest.fn(),
  getUserCheckins: jest.fn(),
  updateAccountPrivacy: jest.fn(),
  changeAccountPassword: jest.fn(),
  deactivateAccount: jest.fn(),
  deleteAccountPermanently: jest.fn(),
}));

jest.mock('@/services/resourceService', () => {
  const actual = jest.requireActual<typeof import('@/services/resourceService')>(
    '@/services/resourceService',
  );
  return {
    ...actual,
    getUserByUsernameOrId: jest.fn(),
  };
});

const mockedImagePicker = jest.mocked(ImagePicker);
const mockedUseRouter = jest.mocked(useRouter);
const mockedUseLocalSearchParams = jest.mocked(useLocalSearchParams);
const mockedGetFollowStatus = jest.mocked(getFollowStatus);
const mockedGetPendingFollowRequests = jest.mocked(getPendingFollowRequests);
const mockedAcceptFollowRequest = jest.mocked(acceptFollowRequest);
const mockedRejectFollowRequest = jest.mocked(rejectFollowRequest);
const mockedFollowUser = jest.mocked(followUser);
const mockedUnfollowUser = jest.mocked(unfollowUser);
const mockedGetUserCheckins = jest.mocked(getUserCheckins);
const mockedUpdateUserProfile = jest.mocked(updateUserProfile);
const mockedUploadUserAvatar = jest.mocked(uploadUserAvatar);
const mockedUploadUserBanner = jest.mocked(uploadUserBanner);
const mockedGetUserByUsernameOrId = jest.mocked(getUserByUsernameOrId);

const SELF_USER: User = {
  id: 'user-self',
  username: 'rafael.m',
  name: 'Rafael Mandel',
  email: 'rafael@studywithus.app',
  status: 'ACTIVE',
  lifetimePoints: 1200,
  currentStreak: 10,
  totalXp: 2500,
  level: 5,
  progressPercent: 60,
  activeTitle: 'Mestre da Consistência',
  activeAvatarBorder: 'BORDER_EMERALD',
  badges: [
    {
      badgeId: 'b-1',
      name: 'Madrugador',
      description: 'Estudou cedo',
      awardedAt: '2025-01-10T00:00:00.000Z',
    },
  ],
  createdAt: '2025-01-01T00:00:00.000Z',
};

const SAMPLE_CHECKIN: FeedItem = {
  id: 'chk-1',
  userId: 'user-self',
  caption: 'Revisei álgebra linear hoje!',
  communityName: 'Matemática',
  mediaKeys: [],
  likesCount: 8,
  commentsCount: 2,
  createdAt: '2025-02-01T12:00:00.000Z',
};

const SAMPLE_REQUESTS: FollowRequestItem[] = [
  {
    id: 'req-1',
    requesterId: 'u-2',
    requesterUsername: 'bia.lima',
    requesterName: 'Beatriz Lima',
    createdAt: '2025-02-01T10:00:00.000Z',
  },
  {
    id: 'req-2',
    requesterId: 'u-3',
    requesterUsername: 'lucas.s',
    requesterName: 'Lucas Souza',
    createdAt: '2025-02-01T11:00:00.000Z',
  },
];

function createAuthValue(user: User = SELF_USER): AuthContextValue {
  return {
    user,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(async () => user),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

function renderWithProviders(ui: React.ReactElement, authValue = createAuthValue()) {
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('ProfileScreen', () => {
  const mockPush = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedGetFollowStatus.mockResolvedValue({
      status: 'SELF',
      followersCount: 15,
      followingCount: 9,
    });
    mockedGetPendingFollowRequests.mockResolvedValue(SAMPLE_REQUESTS);
    mockedGetUserCheckins.mockResolvedValue([SAMPLE_CHECKIN]);
    mockedAcceptFollowRequest.mockResolvedValue(undefined);
    mockedRejectFollowRequest.mockResolvedValue(undefined);
  });

  it('renders followers, badges, check-ins and handles accept/reject follow requests', async () => {
    const { getByTestId, getByText, queryByTestId } = renderWithProviders(
      <ProfileScreen />,
    );

    await waitFor(() => {
      expect(getByTestId('profile-followers-count').props.children).toBe('15');
      expect(getByTestId('follow-requests-section')).toBeTruthy();
      expect(getByText('Madrugador')).toBeTruthy();
      expect(getByText('Revisei álgebra linear hoje!')).toBeTruthy();
    });

    fireEvent.press(getByTestId('accept-follow-request-req-1'));

    await waitFor(() => {
      expect(mockedAcceptFollowRequest).toHaveBeenCalledWith('req-1');
      expect(queryByTestId('follow-request-item-req-1')).toBeNull();
      expect(getByTestId('profile-followers-count').props.children).toBe('16');
    });

    fireEvent.press(getByTestId('reject-follow-request-req-2'));

    await waitFor(() => {
      expect(mockedRejectFollowRequest).toHaveBeenCalledWith('req-2');
      expect(queryByTestId('follow-requests-section')).toBeNull();
    });
  });

  it('opens EditProfileModal, picks avatar/banner and saves updates in order', async () => {
    mockedImagePicker.launchImageLibraryAsync
      .mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: 'file:///mock/avatar.jpg',
            width: 500,
            height: 500,
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: 'file:///mock/banner.jpg',
            width: 1200,
            height: 675,
          },
        ],
      } as never);

    mockedUploadUserAvatar.mockResolvedValueOnce({
      ...SELF_USER,
      avatarUrl: 'https://cdn.studywithus.app/avatar.jpg',
    });
    mockedUploadUserBanner.mockResolvedValueOnce({
      ...SELF_USER,
      bannerUrl: 'https://cdn.studywithus.app/banner.jpg',
    });
    mockedUpdateUserProfile.mockResolvedValueOnce({
      ...SELF_USER,
      name: 'Rafael Updated',
      course: 'Engenharia',
    });

    const { getByTestId, getByText } = renderWithProviders(<ProfileScreen />);

    await waitFor(() => {
      expect(getByTestId('edit-profile-button')).toBeTruthy();
    });

    fireEvent.press(getByTestId('edit-profile-button'));

    fireEvent.press(getByTestId('edit-profile-pick-avatar-button'));
    await waitFor(() => {
      expect(mockedImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(getByTestId('edit-profile-pick-banner-button'));
    await waitFor(() => {
      expect(mockedImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2);
    });

    fireEvent.changeText(getByTestId('edit-profile-name-input'), 'Rafael Updated');
    fireEvent.changeText(getByTestId('edit-profile-course-input'), 'Engenharia');
    fireEvent.press(getByTestId('edit-profile-save-button'));

    await waitFor(() => {
      expect(mockedUploadUserAvatar).toHaveBeenCalledWith('file:///mock/avatar.jpg');
      expect(mockedUploadUserBanner).toHaveBeenCalledWith('file:///mock/banner.jpg');
      expect(mockedUpdateUserProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Rafael Updated',
          course: 'Engenharia',
        }),
      );
      expect(getByText('Rafael Updated')).toBeTruthy();
    });
  });
});

describe('UserProfileScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  it('toggles follow and unfollow on public profile and updates counts', async () => {
    const publicTarget: User = {
      id: 'u-target',
      username: 'ana.silva',
      name: 'Ana Silva',
      email: 'ana@studywithus.app',
      status: 'ACTIVE',
      isPrivate: false,
      lifetimePoints: 900,
      currentStreak: 4,
      totalXp: 1100,
      badges: [],
      createdAt: '2025-01-01T00:00:00.000Z',
    };

    mockedUseLocalSearchParams.mockReturnValue({ username: 'ana.silva' });
    mockedGetUserByUsernameOrId.mockResolvedValue(publicTarget);
    mockedGetFollowStatus
      .mockResolvedValueOnce({ status: 'NONE', followersCount: 10, followingCount: 5 })
      .mockResolvedValueOnce({
        status: 'FOLLOWING',
        followersCount: 11,
        followingCount: 5,
      })
      .mockResolvedValueOnce({ status: 'NONE', followersCount: 10, followingCount: 5 });
    mockedFollowUser.mockResolvedValueOnce({ status: 'FOLLOWING' });
    mockedUnfollowUser.mockResolvedValueOnce({ status: 'NONE' });
    mockedGetUserCheckins.mockResolvedValue([SAMPLE_CHECKIN]);

    const { getByTestId, getByText } = renderWithProviders(<UserProfileScreen />);

    await waitFor(() => {
      expect(getByText('Ana Silva')).toBeTruthy();
      expect(getByText('Seguir')).toBeTruthy();
    });

    fireEvent.press(getByTestId('follow-toggle-button'));

    await waitFor(() => {
      expect(mockedFollowUser).toHaveBeenCalledWith('u-target');
      expect(within(getByTestId('follow-toggle-button')).getByText('Seguindo')).toBeTruthy();
      expect(getByTestId('public-profile-followers-count').props.children).toBe('11');
    });

    fireEvent.press(getByTestId('follow-toggle-button'));

    await waitFor(() => {
      expect(mockedUnfollowUser).toHaveBeenCalledWith('u-target');
      expect(getByText('Seguir')).toBeTruthy();
      expect(getByTestId('public-profile-followers-count').props.children).toBe('10');
    });
  });

  it('hides badges and check-ins when viewing a locked private profile', async () => {
    const privateTarget: User = {
      id: 'u-private',
      username: 'joao.priv',
      name: 'João Privado',
      email: 'joao@studywithus.app',
      status: 'ACTIVE',
      isPrivate: true,
      lifetimePoints: 500,
      currentStreak: 3,
      totalXp: 700,
      badges: [
        {
          badgeId: 'b-secret',
          name: 'Emblema Secreto',
          description: 'Oculto',
          awardedAt: '2025-01-01T00:00:00.000Z',
        },
      ],
      createdAt: '2025-01-01T00:00:00.000Z',
    };

    mockedUseLocalSearchParams.mockReturnValue({ username: 'joao.priv' });
    mockedGetUserByUsernameOrId.mockResolvedValue(privateTarget);
    mockedGetFollowStatus.mockResolvedValueOnce({
      status: 'NONE',
      followersCount: 3,
      followingCount: 4,
    });

    const { getByTestId, getByText, queryByTestId, queryByText } = renderWithProviders(
      <UserProfileScreen />,
    );

    await waitFor(() => {
      expect(getByText('João Privado')).toBeTruthy();
      expect(getByTestId('private-account-locked-card')).toBeTruthy();
    });

    expect(queryByTestId('public-profile-badges-card')).toBeNull();
    expect(queryByTestId('public-profile-checkins-card')).toBeNull();
    expect(queryByText('Emblema Secreto')).toBeNull();
    expect(mockedGetUserCheckins).not.toHaveBeenCalled();
  });
});

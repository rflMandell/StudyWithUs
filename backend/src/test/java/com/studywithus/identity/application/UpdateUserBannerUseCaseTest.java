package com.studywithus.identity.application;

import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.identity.domain.UserStatus;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.media.application.MediaAssetResult;
import com.studywithus.media.application.ValidateMediaOwnershipUseCase;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.domain.MediaStatus;
import com.studywithus.shared.domain.DomainException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Collections;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UpdateUserBannerUseCaseTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private ValidateMediaOwnershipUseCase validateMediaOwnershipUseCase;

    @Mock
    private GetUserProfileUseCase getUserProfileUseCase;

    @Mock
    private MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @InjectMocks
    private UpdateUserBannerUseCase updateUserBannerUseCase;

    private UUID userId;
    private UUID mediaId;
    private User activeUser;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        mediaId = UUID.randomUUID();
        activeUser = User.builder()
                .id(userId)
                .username("testuser")
                .name("Test User")
                .email("test@uni.edu")
                .status(UserStatus.ACTIVE)
                .createdAt(Instant.now().minusSeconds(3600))
                .updatedAt(Instant.now().minusSeconds(3600))
                .build();
    }

    @Test
    @DisplayName("Active user associates USER_BANNER media and updates bannerUrl")
    void shouldUpdateBannerUrlSuccessfully() {
        String bannerUrl = "http://localhost:8080/api/v1/media/public/uploads/user_banner/banner.webp";
        MediaAssetResult mediaResult = new MediaAssetResult(
                mediaId,
                userId,
                MediaPurpose.USER_BANNER,
                MediaStatus.PROCESSED,
                "uploads/user_banner/banner.webp",
                "thumbnails/user_banner/banner.webp",
                bannerUrl,
                "http://localhost:8080/api/v1/media/public/thumbnails/user_banner/banner.webp",
                "image/webp",
                2048L,
                1200,
                400,
                Instant.now(),
                Instant.now(),
                Instant.now()
        );

        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser));
        when(validateMediaOwnershipUseCase.validateAndResolveByMediaId(
                mediaId, userId, MediaPurpose.USER_BANNER
        )).thenReturn(mediaResult);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserProfileResult expected = UserProfileResult.from(
                activeUser, 0, 0, 0, 0, 0, Collections.emptyList()
        );
        when(getUserProfileUseCase.execute(userId)).thenAnswer(inv -> UserProfileResult.from(
                activeUser, 0, 0, 0, 0, 0, Collections.emptyList()
        ));

        UserProfileResult result = updateUserBannerUseCase.execute(userId, mediaId);

        assertThat(activeUser.getBannerUrl()).isEqualTo(bannerUrl);
        assertThat(result.bannerUrl()).isEqualTo(bannerUrl);
        verify(validateMediaOwnershipUseCase).validateAndResolveByMediaId(mediaId, userId, MediaPurpose.USER_BANNER);
        verify(userRepository).save(activeUser);
        verify(getUserProfileUseCase).execute(userId);
    }

    @Test
    @DisplayName("Throws USER_NOT_FOUND when user does not exist")
    void shouldThrowWhenUserNotFound() {
        when(userRepository.findById(userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> updateUserBannerUseCase.execute(userId, mediaId))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        verifyNoInteractions(validateMediaOwnershipUseCase);
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("Propagates DomainException when media validation fails")
    void shouldPropagateMediaValidationError() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser));
        when(validateMediaOwnershipUseCase.validateAndResolveByMediaId(
                mediaId, userId, MediaPurpose.USER_BANNER
        )).thenThrow(new DomainException(HttpStatus.BAD_REQUEST, "INVALID_MEDIA_PURPOSE", "Invalid purpose"));

        assertThatThrownBy(() -> updateUserBannerUseCase.execute(userId, mediaId))
                .isInstanceOf(DomainException.class)
                .hasMessageContaining("Invalid purpose");

        verify(userRepository, never()).save(any());
        verifyNoInteractions(getUserProfileUseCase);
    }
}

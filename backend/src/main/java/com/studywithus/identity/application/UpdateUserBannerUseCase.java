package com.studywithus.identity.application;

import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.media.application.MediaAssetResult;
import com.studywithus.media.application.ValidateMediaOwnershipUseCase;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.shared.domain.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UpdateUserBannerUseCase {

    private final UserRepository userRepository;
    private final ValidateMediaOwnershipUseCase validateMediaOwnershipUseCase;
    private final GetUserProfileUseCase getUserProfileUseCase;
    private final MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @Transactional
    public UserProfileResult execute(UUID userId, UUID mediaId) {
        User user = userRepository.findById(userId)
                .filter(User::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));

        MediaAssetResult media = validateMediaOwnershipUseCase.validateAndResolveByMediaId(
                mediaId, userId, MediaPurpose.USER_BANNER
        );

        String previousBannerUrl = user.getBannerUrl();
        user.setBannerUrl(media.url());
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        if (previousBannerUrl != null && !previousBannerUrl.equals(media.url())) {
            markMediaOrphanedUseCase.markOrphanedByUrl(previousBannerUrl, userId);
        }
        return getUserProfileUseCase.execute(userId);
    }
}

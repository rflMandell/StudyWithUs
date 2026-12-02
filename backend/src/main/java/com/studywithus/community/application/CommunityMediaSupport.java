package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMember;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.media.application.MediaAssetResult;
import com.studywithus.media.application.ValidateMediaOwnershipUseCase;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.shared.domain.DomainException;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Function;

/**
 * Shared helper for owner-only community media updates (cover photo and banner).
 */
final class CommunityMediaSupport {

    private CommunityMediaSupport() {
    }

    static CommunityResult updateOwnerMedia(
            UUID communityId,
            UUID userId,
            UUID mediaId,
            MediaPurpose purpose,
            String forbiddenMessage,
            Function<Community, String> urlGetter,
            BiConsumer<Community, String> urlSetter,
            CommunityRepository communityRepository,
            CommunityMemberRepository communityMemberRepository,
            ValidateMediaOwnershipUseCase validateMediaOwnershipUseCase,
            MarkMediaOrphanedUseCase markMediaOrphanedUseCase
    ) {
        Community community = communityRepository.findById(communityId)
                .filter(Community::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND", "Community not found"));

        CommunityMember member = communityMemberRepository.findByCommunityIdAndUserId(communityId, userId)
                .filter(CommunityMember::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", forbiddenMessage));

        if (!member.isOwner()) {
            throw new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", forbiddenMessage);
        }

        MediaAssetResult media = validateMediaOwnershipUseCase.validateAndResolveByMediaId(
                mediaId, userId, purpose
        );

        String previousUrl = urlGetter.apply(community);
        urlSetter.accept(community, media.url());
        community.setUpdatedAt(Instant.now());
        Community saved = communityRepository.save(community);
        if (previousUrl != null && !previousUrl.equals(media.url())) {
            markMediaOrphanedUseCase.markOrphanedByUrl(previousUrl);
        }
        long membersCount = communityMemberRepository.countActiveMembers(communityId);
        return CommunityResult.from(saved, membersCount, member.getRole());
    }
}

package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.media.application.ValidateMediaOwnershipUseCase;
import com.studywithus.media.domain.MediaPurpose;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UpdateCommunityCoverUseCase {

    private final CommunityRepository communityRepository;
    private final CommunityMemberRepository communityMemberRepository;
    private final ValidateMediaOwnershipUseCase validateMediaOwnershipUseCase;
    private final MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @Transactional
    public CommunityResult execute(UUID communityId, UUID userId, UUID mediaId) {
        return CommunityMediaSupport.updateOwnerMedia(
                communityId,
                userId,
                mediaId,
                MediaPurpose.COMMUNITY_COVER,
                "Only community owners can update community photo",
                Community::getImageUrl,
                Community::setImageUrl,
                communityRepository,
                communityMemberRepository,
                validateMediaOwnershipUseCase,
                markMediaOrphanedUseCase
        );
    }
}

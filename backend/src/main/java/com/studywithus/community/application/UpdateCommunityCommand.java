package com.studywithus.community.application;

import com.studywithus.community.domain.CommunityVisibility;

import java.util.UUID;

public record UpdateCommunityCommand(
        UUID communityId,
        UUID userId,
        String name,
        String description,
        CommunityVisibility visibility,
        String timezone,
        String rankingType,
        Boolean removeImage,
        Boolean removeBanner
) {
}

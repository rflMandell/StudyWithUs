package com.studywithus.community.presentation;

import com.studywithus.community.application.UpdateCommunityCommand;
import com.studywithus.community.domain.CommunityVisibility;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record UpdateCommunityRequest(
        @Size(min = 2, max = 100, message = "Name must be between 2 and 100 characters")
        String name,

        @Size(max = 1000, message = "Description must not exceed 1000 characters")
        String description,

        CommunityVisibility visibility,

        @Size(max = 50, message = "Timezone must not exceed 50 characters")
        String timezone,

        @Size(max = 50, message = "Ranking type must not exceed 50 characters")
        String rankingType,

        Boolean removeImage,

        Boolean removeBanner
) {
    public UpdateCommunityCommand toCommand(UUID communityId, UUID userId) {
        return new UpdateCommunityCommand(
                communityId,
                userId,
                name,
                description,
                visibility,
                timezone,
                rankingType,
                removeImage,
                removeBanner
        );
    }
}

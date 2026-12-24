package com.studywithus.social.domain;

import java.time.Instant;
import java.util.UUID;

public record FollowRequestCreatedEvent(
        UUID requestId,
        UUID requesterId,
        UUID targetUserId,
        Instant occurredAt
) {
}

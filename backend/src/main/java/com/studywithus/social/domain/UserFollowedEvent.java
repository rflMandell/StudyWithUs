package com.studywithus.social.domain;

import java.time.Instant;
import java.util.UUID;

public record UserFollowedEvent(
        UUID followerId,
        UUID targetUserId,
        Instant occurredAt
) {
}

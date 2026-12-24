package com.studywithus.gamification.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record StreakAtRiskEvent(
        UUID userId,
        int currentStreak,
        LocalDate lastActivityDate,
        Instant occurredAt
) {
}

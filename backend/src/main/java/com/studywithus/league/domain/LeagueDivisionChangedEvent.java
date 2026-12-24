package com.studywithus.league.domain;

import java.time.Instant;
import java.util.UUID;

public record LeagueDivisionChangedEvent(
        UUID userId,
        UUID seasonId,
        String weekKey,
        LeagueDivision previousDivision,
        LeagueDivision nextDivision,
        LeagueOutcome outcome,
        int finalRank,
        Instant occurredAt
) {
}

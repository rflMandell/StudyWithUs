package com.studywithus.gamification.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserStreakRepository {
    UserStreak save(UserStreak streak);
    Optional<UserStreak> findByUserId(UUID userId);
    List<UserStreak> findAtRiskStreaks(LocalDate lastActivityDate);
}

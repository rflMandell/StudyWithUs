package com.studywithus.gamification.infrastructure;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface SpringDataUserStreakRepository extends JpaRepository<UserStreakJpaEntity, UUID> {
    @Query("SELECT s FROM UserStreakJpaEntity s WHERE s.currentStreak > 0 AND s.lastActivityDate = :lastActivityDate")
    List<UserStreakJpaEntity> findAtRiskStreaks(@Param("lastActivityDate") LocalDate lastActivityDate);
}

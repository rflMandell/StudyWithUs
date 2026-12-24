package com.studywithus.gamification.application;

import com.studywithus.gamification.domain.StreakAtRiskEvent;
import com.studywithus.gamification.domain.UserStreak;
import com.studywithus.gamification.domain.UserStreakRepository;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class CheckStreakRiskUseCase {

    private final UserStreakRepository userStreakRepository;
    private final UserRepository userRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public int execute() {
        return execute(LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional(readOnly = true)
    public int execute(LocalDate referenceDate) {
        LocalDate yesterday = referenceDate.minusDays(1);
        List<UserStreak> atRisk = userStreakRepository.findAtRiskStreaks(yesterday);
        if (atRisk.isEmpty()) {
            return 0;
        }

        Instant now = Instant.now();
        int published = 0;
        for (UserStreak streak : atRisk) {
            boolean isActiveUser = userRepository.findById(streak.getUserId())
                    .filter(User::isActive)
                    .isPresent();
            if (!isActiveUser) {
                continue;
            }
            eventPublisher.publishEvent(new StreakAtRiskEvent(
                    streak.getUserId(),
                    streak.getCurrentStreak(),
                    streak.getLastActivityDate(),
                    now
            ));
            published++;
        }

        log.info("Published {} streak-at-risk alerts for referenceDate={}", published, referenceDate);
        return published;
    }
}

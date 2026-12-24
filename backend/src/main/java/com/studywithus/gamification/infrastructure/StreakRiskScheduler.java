package com.studywithus.gamification.infrastructure;

import com.studywithus.gamification.application.CheckStreakRiskUseCase;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@ConditionalOnProperty(name = "app.streak.risk-alert-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class StreakRiskScheduler {

    private final CheckStreakRiskUseCase checkStreakRiskUseCase;

    @Scheduled(cron = "${app.streak.risk-alert-cron:0 0 21 * * *}", zone = "UTC")
    public void checkStreaksAtRisk() {
        log.info("Running scheduled streak risk check job");
        checkStreakRiskUseCase.execute();
    }
}

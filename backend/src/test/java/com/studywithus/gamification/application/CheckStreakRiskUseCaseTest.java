package com.studywithus.gamification.application;

import com.studywithus.gamification.domain.StreakAtRiskEvent;
import com.studywithus.gamification.domain.UserStreak;
import com.studywithus.gamification.domain.UserStreakRepository;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.identity.domain.UserStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CheckStreakRiskUseCaseTest {

    @Mock
    private UserStreakRepository userStreakRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private CheckStreakRiskUseCase useCase;

    @Test
    @DisplayName("Publishes StreakAtRiskEvent only for active users whose last activity was yesterday")
    void shouldPublishOnlyForActiveUsersAtRisk() {
        LocalDate referenceDate = LocalDate.of(2026, 12, 24);
        LocalDate yesterday = referenceDate.minusDays(1);

        UUID activeUserId = UUID.randomUUID();
        UUID inactiveUserId = UUID.randomUUID();

        UserStreak activeStreak = UserStreak.builder()
                .userId(activeUserId)
                .currentStreak(9)
                .longestStreak(15)
                .lastActivityDate(yesterday)
                .build();
        UserStreak inactiveStreak = UserStreak.builder()
                .userId(inactiveUserId)
                .currentStreak(4)
                .longestStreak(4)
                .lastActivityDate(yesterday)
                .build();

        when(userStreakRepository.findAtRiskStreaks(yesterday)).thenReturn(List.of(activeStreak, inactiveStreak));
        when(userRepository.findById(activeUserId)).thenReturn(Optional.of(
                User.builder().id(activeUserId).status(UserStatus.ACTIVE).build()
        ));
        when(userRepository.findById(inactiveUserId)).thenReturn(Optional.of(
                User.builder().id(inactiveUserId).status(UserStatus.DEACTIVATED).build()
        ));

        int count = useCase.execute(referenceDate);

        assertThat(count).isEqualTo(1);
        ArgumentCaptor<StreakAtRiskEvent> captor = ArgumentCaptor.forClass(StreakAtRiskEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(activeUserId);
        assertThat(captor.getValue().currentStreak()).isEqualTo(9);
        assertThat(captor.getValue().lastActivityDate()).isEqualTo(yesterday);
    }
}

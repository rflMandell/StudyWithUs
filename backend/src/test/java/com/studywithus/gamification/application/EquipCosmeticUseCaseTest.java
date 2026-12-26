package com.studywithus.gamification.application;

import com.studywithus.gamification.domain.UserCosmeticRepository;
import com.studywithus.gamification.domain.UserLevel;
import com.studywithus.gamification.domain.UserLevelRepository;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.application.PlanLimitService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EquipCosmeticUseCaseTest {

    @Mock
    private UserLevelRepository userLevelRepository;

    @Mock
    private UserCosmeticRepository userCosmeticRepository;

    @Mock
    private PlanLimitService planLimitService;

    @InjectMocks
    private EquipCosmeticUseCase useCase;

    private UUID userId;
    private UserLevel userLevel;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        userLevel = UserLevel.initial(userId);
    }

    @Test
    @DisplayName("Should block FREE user from equipping Pro title")
    void shouldBlockFreeUserOnProTitle() {
        when(userLevelRepository.findByUserId(userId)).thenReturn(Optional.of(userLevel));
        doThrow(new DomainException(HttpStatus.FORBIDDEN, "PAYWALL_PREMIUM_REQUIRED", "Pro required"))
                .when(planLimitService).assertPremium(userId, "cosmetics");

        assertThatThrownBy(() -> useCase.execute(userId, "TITLE_PRO_SCHOLAR", null))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(de.getCode()).isEqualTo("PAYWALL_PREMIUM_REQUIRED");
                });

        verify(userLevelRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should block FREE user from equipping Pro border")
    void shouldBlockFreeUserOnProBorder() {
        when(userLevelRepository.findByUserId(userId)).thenReturn(Optional.of(userLevel));
        doThrow(new DomainException(HttpStatus.FORBIDDEN, "PAYWALL_PREMIUM_REQUIRED", "Pro required"))
                .when(planLimitService).assertPremium(userId, "cosmetics");

        assertThatThrownBy(() -> useCase.execute(userId, null, "BORDER_PRO_ROYAL"))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(de.getCode()).isEqualTo("PAYWALL_PREMIUM_REQUIRED");
                });

        verify(userLevelRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should allow PREMIUM user to equip Pro title and border")
    void shouldAllowPremiumUserToEquipProCosmetics() {
        when(userLevelRepository.findByUserId(userId)).thenReturn(Optional.of(userLevel));
        doNothing().when(planLimitService).assertPremium(userId, "cosmetics");
        when(userLevelRepository.save(any(UserLevel.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userCosmeticRepository.findByUserId(userId)).thenReturn(List.of());

        UserLevelResult result = useCase.execute(userId, "TITLE_PRO_SCHOLAR", "BORDER_PRO_ROYAL");

        assertThat(result.activeTitle()).isEqualTo("Estudante Pro");
        assertThat(result.activeAvatarBorder()).isEqualTo("BORDER_PRO_ROYAL");
        verify(userLevelRepository).save(userLevel);
    }
}

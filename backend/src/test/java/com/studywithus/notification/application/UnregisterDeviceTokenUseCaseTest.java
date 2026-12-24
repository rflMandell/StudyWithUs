package com.studywithus.notification.application;

import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.shared.domain.DomainException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class UnregisterDeviceTokenUseCaseTest {

    @Mock
    private DeviceTokenRepository repository;

    @InjectMocks
    private UnregisterDeviceTokenUseCase useCase;

    @Test
    @DisplayName("Deletes trimmed token scoped strictly to owner userId")
    void shouldDeleteOwnToken() {
        UUID userId = UUID.randomUUID();

        useCase.execute(new UnregisterDeviceTokenCommand(userId, "  token-abc  "));

        verify(repository).deleteByUserIdAndToken(userId, "token-abc");
    }

    @Test
    @DisplayName("Rejects blank token with INVALID_TOKEN")
    void shouldRejectBlankToken() {
        assertThatThrownBy(() -> useCase.execute(new UnregisterDeviceTokenCommand(UUID.randomUUID(), "  ")))
                .isInstanceOf(DomainException.class)
                .extracting("code")
                .isEqualTo("INVALID_TOKEN");

        verifyNoInteractions(repository);
    }
}

package com.studywithus.notification.application;

import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.shared.domain.DomainException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RegisterDeviceTokenUseCaseTest {

    @Mock
    private DeviceTokenRepository repository;

    @InjectMocks
    private RegisterDeviceTokenUseCase useCase;

    @Test
    @DisplayName("Registers valid iOS and Android tokens with normalized platform and appVersion")
    void shouldRegisterValidIosAndAndroidTokens() {
        UUID userId = UUID.randomUUID();
        when(repository.findAllByToken(any())).thenReturn(List.of());
        when(repository.findByUserIdAndToken(any(), any())).thenReturn(Optional.empty());

        useCase.execute(new RegisterDeviceTokenCommand(userId, "  ios-token-123  ", "ios", " 1.2.0 "));
        useCase.execute(new RegisterDeviceTokenCommand(userId, "android-token-456", "android", "1.3.1"));

        ArgumentCaptor<DeviceToken> captor = ArgumentCaptor.forClass(DeviceToken.class);
        verify(repository, times(2)).save(captor.capture());

        List<DeviceToken> saved = captor.getAllValues();
        assertThat(saved.get(0).getUserId()).isEqualTo(userId);
        assertThat(saved.get(0).getToken()).isEqualTo("ios-token-123");
        assertThat(saved.get(0).getPlatform()).isEqualTo("IOS");
        assertThat(saved.get(0).getAppVersion()).isEqualTo("1.2.0");
        assertThat(saved.get(0).isActive()).isTrue();

        assertThat(saved.get(1).getUserId()).isEqualTo(userId);
        assertThat(saved.get(1).getToken()).isEqualTo("android-token-456");
        assertThat(saved.get(1).getPlatform()).isEqualTo("ANDROID");
        assertThat(saved.get(1).getAppVersion()).isEqualTo("1.3.1");
        assertThat(saved.get(1).isActive()).isTrue();
    }

    @Test
    @DisplayName("Rejects blank token with INVALID_TOKEN")
    void shouldRejectBlankToken() {
        assertThatThrownBy(() -> useCase.execute(new RegisterDeviceTokenCommand(UUID.randomUUID(), "   ", "IOS")))
                .isInstanceOf(DomainException.class)
                .extracting("code")
                .isEqualTo("INVALID_TOKEN");
    }

    @Test
    @DisplayName("Rejects invalid platform with INVALID_PLATFORM")
    void shouldRejectInvalidPlatform() {
        assertThatThrownBy(() -> useCase.execute(new RegisterDeviceTokenCommand(UUID.randomUUID(), "token-1", "WINDOWS_PHONE")))
                .isInstanceOf(DomainException.class)
                .extracting("code")
                .isEqualTo("INVALID_PLATFORM");
    }

    @Test
    @DisplayName("Upserts existing token for same user updating platform and appVersion")
    void shouldUpsertExistingTokenUpdatingAppVersion() {
        UUID userId = UUID.randomUUID();
        DeviceToken existing = DeviceToken.create(userId, "shared-token", "ANDROID", "1.0.0");
        existing.deactivate();

        when(repository.findAllByToken("shared-token")).thenReturn(List.of(existing));
        when(repository.findByUserIdAndToken(userId, "shared-token")).thenReturn(Optional.of(existing));

        useCase.execute(new RegisterDeviceTokenCommand(userId, "shared-token", "android", "2.0.0"));

        verify(repository).save(existing);
        assertThat(existing.isActive()).isTrue();
        assertThat(existing.getPlatform()).isEqualTo("ANDROID");
        assertThat(existing.getAppVersion()).isEqualTo("2.0.0");
    }

    @Test
    @DisplayName("Deactivates active token belonging to another user on account switch")
    void shouldDeactivateTokenReassignedFromAnotherUser() {
        UUID previousUserId = UUID.randomUUID();
        UUID newUserId = UUID.randomUUID();
        DeviceToken otherUserToken = DeviceToken.create(previousUserId, "device-token", "IOS", "1.0.0");

        when(repository.findAllByToken("device-token")).thenReturn(List.of(otherUserToken));
        when(repository.findByUserIdAndToken(newUserId, "device-token")).thenReturn(Optional.empty());

        useCase.execute(new RegisterDeviceTokenCommand(newUserId, "device-token", "IOS", "1.1.0"));

        assertThat(otherUserToken.isActive()).isFalse();
        ArgumentCaptor<DeviceToken> captor = ArgumentCaptor.forClass(DeviceToken.class);
        verify(repository, times(2)).save(captor.capture());

        assertThat(captor.getAllValues())
                .anySatisfy(token -> {
                    assertThat(token.getUserId()).isEqualTo(previousUserId);
                    assertThat(token.isActive()).isFalse();
                })
                .anySatisfy(token -> {
                    assertThat(token.getUserId()).isEqualTo(newUserId);
                    assertThat(token.isActive()).isTrue();
                    assertThat(token.getAppVersion()).isEqualTo("1.1.0");
                });
    }
}

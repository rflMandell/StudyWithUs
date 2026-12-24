package com.studywithus.notification.infrastructure;

import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.notification.domain.PushDeliveryResult;
import com.studywithus.notification.domain.PushMessage;
import com.studywithus.notification.domain.PushNotificationGateway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PushNotificationSenderTest {

    @Mock
    private DeviceTokenRepository deviceTokenRepository;

    @Mock
    private PushNotificationGateway pushNotificationGateway;

    @InjectMocks
    private PushNotificationSender sender;

    @Test
    @DisplayName("Dispatches to all active devices and auto-deactivates invalid tokens")
    void shouldDispatchToAllActiveDevicesAndDeactivateInvalidTokens() {
        UUID userId = UUID.randomUUID();
        DeviceToken validToken = DeviceToken.create(userId, "valid-token-123", "IOS", "1.0.0");
        DeviceToken invalidToken = DeviceToken.create(userId, "expired-token-456", "ANDROID", "1.0.0");

        when(deviceTokenRepository.findActiveTokensByUserId(userId)).thenReturn(List.of(validToken, invalidToken));
        when(pushNotificationGateway.send(eq(validToken), any(PushMessage.class)))
                .thenReturn(PushDeliveryResult.delivered("msg-1"));
        when(pushNotificationGateway.send(eq(invalidToken), any(PushMessage.class)))
                .thenReturn(PushDeliveryResult.invalidToken("UNREGISTERED", "Token is unregistered"));

        sender.sendPushNotification(userId, "Title", "Body", Map.of("type", "NEW_FOLLOWER"));

        verify(pushNotificationGateway).send(eq(validToken), any(PushMessage.class));
        verify(pushNotificationGateway).send(eq(invalidToken), any(PushMessage.class));
        assertThat(validToken.isActive()).isTrue();
        assertThat(invalidToken.isActive()).isFalse();
        verify(deviceTokenRepository, never()).save(validToken);
        verify(deviceTokenRepository).save(invalidToken);
    }

    @Test
    @DisplayName("Skips gracefully when user has no active tokens")
    void shouldSkipWhenNoActiveTokens() {
        UUID userId = UUID.randomUUID();
        when(deviceTokenRepository.findActiveTokensByUserId(userId)).thenReturn(List.of());

        sender.sendPushNotification(userId, "Title", "Body", Map.of());

        verifyNoInteractions(pushNotificationGateway);
    }
}

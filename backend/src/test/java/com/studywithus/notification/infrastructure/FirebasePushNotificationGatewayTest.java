package com.studywithus.notification.infrastructure;

import com.google.firebase.ErrorCode;
import com.google.firebase.FirebaseException;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MessagingErrorCode;
import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.PushDeliveryResult;
import com.studywithus.notification.domain.PushMessage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FirebasePushNotificationGatewayTest {

    @Mock
    private FirebaseMessaging firebaseMessaging;

    @Test
    @DisplayName("Returns SKIPPED_UNCONFIGURED when FirebaseMessaging is null")
    void shouldSkipWhenUnconfigured() {
        FirebasePushNotificationGateway gateway = new FirebasePushNotificationGateway(null);
        DeviceToken token = DeviceToken.create(UUID.randomUUID(), "tok-1", "ANDROID", "1.0.0");

        PushDeliveryResult result = gateway.send(token, new PushMessage("Title", "Body", Map.of()));

        assertThat(result.status()).isEqualTo(PushDeliveryResult.Status.SKIPPED_UNCONFIGURED);
        assertThat(result.isInvalidToken()).isFalse();
    }

    @Test
    @DisplayName("Sends Android message with AndroidConfig and no ApnsConfig")
    void shouldBuildAndroidConfig() throws Exception {
        FirebasePushNotificationGateway gateway = new FirebasePushNotificationGateway(firebaseMessaging);
        DeviceToken token = DeviceToken.create(UUID.randomUUID(), "android-tok", "ANDROID", "1.2.0");
        when(firebaseMessaging.send(any(Message.class))).thenReturn("projects/test/messages/1");

        PushDeliveryResult result = gateway.send(token, new PushMessage("Hi", "World", Map.of("key", "value")));

        assertThat(result.status()).isEqualTo(PushDeliveryResult.Status.DELIVERED);
        assertThat(result.providerMessageId()).isEqualTo("projects/test/messages/1");

        ArgumentCaptor<Message> captor = ArgumentCaptor.forClass(Message.class);
        verify(firebaseMessaging).send(captor.capture());
        Message message = captor.getValue();

        assertThat(readField(message, "androidConfig")).isNotNull();
        assertThat(readField(message, "apnsConfig")).isNull();
        assertThat(readField(message, "token")).isEqualTo("android-tok");
    }

    @Test
    @DisplayName("Sends iOS message with ApnsConfig and no AndroidConfig")
    void shouldBuildApnsConfig() throws Exception {
        FirebasePushNotificationGateway gateway = new FirebasePushNotificationGateway(firebaseMessaging);
        DeviceToken token = DeviceToken.create(UUID.randomUUID(), "ios-tok", "IOS", "1.2.0");
        when(firebaseMessaging.send(any(Message.class))).thenReturn("projects/test/messages/2");

        PushDeliveryResult result = gateway.send(token, new PushMessage("Hi", "iOS", Map.of("type", "STREAK_RISK")));

        assertThat(result.status()).isEqualTo(PushDeliveryResult.Status.DELIVERED);
        assertThat(result.providerMessageId()).isEqualTo("projects/test/messages/2");

        ArgumentCaptor<Message> captor = ArgumentCaptor.forClass(Message.class);
        verify(firebaseMessaging).send(captor.capture());
        Message message = captor.getValue();

        assertThat(readField(message, "apnsConfig")).isNotNull();
        assertThat(readField(message, "androidConfig")).isNull();
        assertThat(readField(message, "token")).isEqualTo("ios-tok");
    }

    @Test
    @DisplayName("Maps UNREGISTERED FirebaseMessagingException to INVALID_TOKEN")
    void shouldMapUnregisteredToInvalidToken() throws Exception {
        FirebasePushNotificationGateway gateway = new FirebasePushNotificationGateway(firebaseMessaging);
        DeviceToken token = DeviceToken.create(UUID.randomUUID(), "dead-tok", "IOS", "1.0.0");

        FirebaseMessagingException ex = createFirebaseMessagingException(
                ErrorCode.NOT_FOUND,
                MessagingErrorCode.UNREGISTERED,
                "Requested entity was not found."
        );
        when(firebaseMessaging.send(any(Message.class))).thenThrow(ex);

        PushDeliveryResult result = gateway.send(token, new PushMessage("Hi", "Body", Map.of()));

        assertThat(result.status()).isEqualTo(PushDeliveryResult.Status.INVALID_TOKEN);
        assertThat(result.isInvalidToken()).isTrue();
        assertThat(result.errorCode()).isEqualTo("UNREGISTERED");
    }

    private static FirebaseMessagingException createFirebaseMessagingException(
            ErrorCode errorCode,
            MessagingErrorCode messagingErrorCode,
            String message
    ) throws Exception {
        FirebaseException base = new FirebaseException(errorCode, message, null);
        Method factory = FirebaseMessagingException.class.getDeclaredMethod(
                "withMessagingErrorCode", FirebaseException.class, MessagingErrorCode.class);
        factory.setAccessible(true);
        return (FirebaseMessagingException) factory.invoke(null, base, messagingErrorCode);
    }

    private static Object readField(Message message, String fieldName) throws Exception {
        Field field = Message.class.getDeclaredField(fieldName);
        field.setAccessible(true);
        return field.get(message);
    }
}

package com.studywithus.notification.infrastructure;

import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.ApnsConfig;
import com.google.firebase.messaging.Aps;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.Notification;
import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.PushDeliveryResult;
import com.studywithus.notification.domain.PushMessage;
import com.studywithus.notification.domain.PushNotificationGateway;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class FirebasePushNotificationGateway implements PushNotificationGateway {

    private final FirebaseMessaging firebaseMessaging;

    public FirebasePushNotificationGateway(@Autowired(required = false) FirebaseMessaging firebaseMessaging) {
        this.firebaseMessaging = firebaseMessaging;
    }

    @Override
    public PushDeliveryResult send(DeviceToken deviceToken, PushMessage message) {
        if (firebaseMessaging == null) {
            return PushDeliveryResult.skipped("FCM not configured");
        }

        try {
            Message.Builder builder = Message.builder()
                    .setToken(deviceToken.getToken())
                    .setNotification(Notification.builder()
                            .setTitle(message.title())
                            .setBody(message.body())
                            .build());

            if (message.data() != null && !message.data().isEmpty()) {
                builder.putAllData(message.data());
            }

            if ("ANDROID".equalsIgnoreCase(deviceToken.getPlatform())) {
                builder.setAndroidConfig(AndroidConfig.builder()
                        .setPriority(AndroidConfig.Priority.HIGH)
                        .setNotification(AndroidNotification.builder()
                                .setChannelId("studywithus_default")
                                .build())
                        .build());
            } else if ("IOS".equalsIgnoreCase(deviceToken.getPlatform())) {
                builder.setApnsConfig(ApnsConfig.builder()
                        .setAps(Aps.builder()
                                .setSound("default")
                                .setMutableContent(true)
                                .setContentAvailable(true)
                                .build())
                        .build());
            }

            String messageId = firebaseMessaging.send(builder.build());
            return PushDeliveryResult.delivered(messageId);
        } catch (FirebaseMessagingException ex) {
            MessagingErrorCode errorCode = ex.getMessagingErrorCode();
            String code = errorCode != null
                    ? errorCode.name()
                    : (ex.getErrorCode() != null ? ex.getErrorCode().name() : "UNKNOWN");

            if (errorCode == MessagingErrorCode.UNREGISTERED
                    || errorCode == MessagingErrorCode.INVALID_ARGUMENT
                    || errorCode == MessagingErrorCode.SENDER_ID_MISMATCH) {
                return PushDeliveryResult.invalidToken(code, ex.getMessage());
            }
            return PushDeliveryResult.failed(code, ex.getMessage());
        } catch (Exception ex) {
            return PushDeliveryResult.failed("UNEXPECTED_ERROR", ex.getMessage());
        }
    }
}

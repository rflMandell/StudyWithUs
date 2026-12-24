package com.studywithus.notification.infrastructure;

import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.notification.domain.PushDeliveryResult;
import com.studywithus.notification.domain.PushMessage;
import com.studywithus.notification.domain.PushNotificationGateway;
import com.studywithus.notification.domain.PushNotificationPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class PushNotificationSender implements PushNotificationPort {

    private final DeviceTokenRepository deviceTokenRepository;
    private final PushNotificationGateway pushNotificationGateway;

    @Override
    @Async
    public void sendPushNotification(UUID userId, String title, String body, Map<String, String> data) {
        try {
            List<DeviceToken> activeTokens = deviceTokenRepository.findActiveTokensByUserId(userId);
            if (activeTokens.isEmpty()) {
                log.debug("No active device tokens found for user: {}", userId);
                return;
            }

            PushMessage message = new PushMessage(title, body, data);
            for (DeviceToken token : activeTokens) {
                String tokenPrefix = token.getToken() != null
                        ? token.getToken().substring(0, Math.min(8, token.getToken().length()))
                        : "null";

                PushDeliveryResult result = pushNotificationGateway.send(token, message);
                if (result.isInvalidToken()) {
                    log.info("Deactivating invalid device token for user {} on platform {} [tokenPrefix={}, code={}]",
                            userId, token.getPlatform(), tokenPrefix, result.errorCode());
                    token.deactivate();
                    deviceTokenRepository.save(token);
                } else if (result.status() == PushDeliveryResult.Status.DELIVERED) {
                    log.info("Delivered push notification to user {} on platform {} [tokenPrefix={}, messageId={}] title='{}'",
                            userId, token.getPlatform(), tokenPrefix, result.providerMessageId(), title);
                } else if (result.status() == PushDeliveryResult.Status.SKIPPED_UNCONFIGURED) {
                    log.debug("Skipped push notification to user {} on platform {} [tokenPrefix={}]: {}",
                            userId, token.getPlatform(), tokenPrefix, result.errorMessage());
                } else {
                    log.warn("Failed push notification to user {} on platform {} [tokenPrefix={}, code={}]: {}",
                            userId, token.getPlatform(), tokenPrefix, result.errorCode(), result.errorMessage());
                }
            }
        } catch (Exception ex) {
            log.error("Failed to send push notification to user {}: {}", userId, ex.getMessage(), ex);
        }
    }
}

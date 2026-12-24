package com.studywithus.subscription.infrastructure;

import com.studywithus.subscription.domain.MobileWebhookVerifierPort;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class RevenueCatWebhookVerifier implements MobileWebhookVerifierPort {

    private final String webhookSecret;

    public RevenueCatWebhookVerifier(
            @Value("${subscription.revenuecat.webhook-secret:}") String webhookSecret
    ) {
        this.webhookSecret = webhookSecret;
    }

    @Override
    public boolean verifyAuthorizationHeader(String authorizationHeader) {
        if (webhookSecret == null || webhookSecret.isBlank()
                || authorizationHeader == null || authorizationHeader.isBlank()) {
            return false;
        }

        String provided = authorizationHeader.trim();
        if (provided.length() >= 7 && provided.substring(0, 7).equalsIgnoreCase("Bearer ")) {
            provided = provided.substring(7).trim();
        }

        if (provided.isEmpty()) {
            return false;
        }

        return MessageDigest.isEqual(
                webhookSecret.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8)
        );
    }
}

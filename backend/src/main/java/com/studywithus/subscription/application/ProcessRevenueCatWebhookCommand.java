package com.studywithus.subscription.application;

public record ProcessRevenueCatWebhookCommand(
        String authorizationHeader,
        String rawPayload
) {
}

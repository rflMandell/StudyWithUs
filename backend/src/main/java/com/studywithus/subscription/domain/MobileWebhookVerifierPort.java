package com.studywithus.subscription.domain;

public interface MobileWebhookVerifierPort {
    boolean verifyAuthorizationHeader(String authorizationHeader);
}

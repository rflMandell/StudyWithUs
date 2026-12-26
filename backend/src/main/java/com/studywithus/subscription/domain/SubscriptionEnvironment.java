package com.studywithus.subscription.domain;

import java.util.Locale;

public enum SubscriptionEnvironment {
    PRODUCTION,
    SANDBOX;

    public static SubscriptionEnvironment fromString(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return switch (value.trim().toUpperCase(Locale.ROOT)) {
            case "PRODUCTION", "PROD" -> PRODUCTION;
            case "SANDBOX" -> SANDBOX;
            default -> null;
        };
    }
}

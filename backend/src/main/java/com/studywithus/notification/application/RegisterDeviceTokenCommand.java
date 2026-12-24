package com.studywithus.notification.application;

import java.util.UUID;

public record RegisterDeviceTokenCommand(
        UUID userId,
        String token,
        String platform,
        String appVersion
) {
    public RegisterDeviceTokenCommand(UUID userId, String token, String platform) {
        this(userId, token, platform, null);
    }
}

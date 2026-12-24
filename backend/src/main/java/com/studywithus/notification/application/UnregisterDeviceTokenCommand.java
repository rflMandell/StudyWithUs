package com.studywithus.notification.application;

import java.util.UUID;

public record UnregisterDeviceTokenCommand(
        UUID userId,
        String token
) {
}

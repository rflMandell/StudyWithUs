package com.studywithus.notification.domain;

public record PushDeliveryResult(
        Status status,
        String providerMessageId,
        String errorCode,
        String errorMessage
) {
    public enum Status {
        DELIVERED,
        INVALID_TOKEN,
        SKIPPED_UNCONFIGURED,
        FAILED
    }

    public boolean isInvalidToken() {
        return status == Status.INVALID_TOKEN;
    }

    public static PushDeliveryResult delivered(String messageId) {
        return new PushDeliveryResult(Status.DELIVERED, messageId, null, null);
    }

    public static PushDeliveryResult invalidToken(String code, String message) {
        return new PushDeliveryResult(Status.INVALID_TOKEN, null, code, message);
    }

    public static PushDeliveryResult skipped(String reason) {
        return new PushDeliveryResult(Status.SKIPPED_UNCONFIGURED, null, "SKIPPED", reason);
    }

    public static PushDeliveryResult failed(String code, String message) {
        return new PushDeliveryResult(Status.FAILED, null, code, message);
    }
}

package com.studywithus.notification.domain;

public interface PushNotificationGateway {
    PushDeliveryResult send(DeviceToken deviceToken, PushMessage message);
}

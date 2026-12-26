package com.studywithus.subscription.domain;

import java.util.Optional;
import java.util.UUID;

public interface RevenueCatApiPort {
    boolean isConfigured();
    Optional<RevenueCatSubscriberSnapshot> fetchSubscriber(UUID userId);
}

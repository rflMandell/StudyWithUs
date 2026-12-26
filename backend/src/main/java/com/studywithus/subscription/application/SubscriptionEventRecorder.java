package com.studywithus.subscription.application;

import com.studywithus.subscription.domain.SubscriptionEvent;
import com.studywithus.subscription.domain.SubscriptionEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubscriptionEventRecorder {

    private final SubscriptionEventRepository subscriptionEventRepository;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean recordIfAbsent(UUID subscriptionId, String providerEventId, String eventType, String rawPayload) {
        if (subscriptionEventRepository.existsByProviderEventId(providerEventId)) {
            log.info("Duplicate subscription webhook event ignored: {}", providerEventId);
            return false;
        }
        SubscriptionEvent event = SubscriptionEvent.create(
                subscriptionId,
                providerEventId,
                eventType,
                rawPayload
        );
        try {
            subscriptionEventRepository.save(event);
            return true;
        } catch (DataIntegrityViolationException ex) {
            log.info("Duplicate subscription webhook event ignored (concurrent): {}", providerEventId);
            return false;
        }
    }
}

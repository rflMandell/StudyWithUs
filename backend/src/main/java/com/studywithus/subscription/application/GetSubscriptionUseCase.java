package com.studywithus.subscription.application;

import com.studywithus.subscription.domain.SubscriptionRepository;
import com.studywithus.subscription.domain.SubscriptionStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GetSubscriptionUseCase {

    private final SubscriptionRepository subscriptionRepository;

    @Transactional
    public SubscriptionResult execute(UUID userId) {
        return subscriptionRepository.findByUserId(userId)
                .map(sub -> {
                    if ((sub.getStatus() == SubscriptionStatus.ACTIVE || sub.getStatus() == SubscriptionStatus.PAST_DUE)
                            && !sub.isActive()) {
                        sub.expire();
                        subscriptionRepository.save(sub);
                    }
                    return SubscriptionResult.fromDomain(sub);
                })
                .orElseGet(() -> SubscriptionResult.free(userId));
    }
}

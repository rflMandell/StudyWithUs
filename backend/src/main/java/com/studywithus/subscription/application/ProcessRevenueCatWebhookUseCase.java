package com.studywithus.subscription.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.domain.MobileWebhookVerifierPort;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionCanceledEvent;
import com.studywithus.subscription.domain.SubscriptionEvent;
import com.studywithus.subscription.domain.SubscriptionEventRepository;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProcessRevenueCatWebhookUseCase {

    private static final String PROVIDER_EVENT_PREFIX = "rc:";
    private static final Set<String> HANDLED_EVENT_TYPES = Set.of(
            "INITIAL_PURCHASE",
            "NON_RENEWING_PURCHASE",
            "UNCANCELLATION",
            "PRODUCT_CHANGE",
            "RENEWAL",
            "BILLING_ISSUE",
            "CANCELLATION",
            "EXPIRATION"
    );

    private final MobileWebhookVerifierPort mobileWebhookVerifierPort;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionEventRepository subscriptionEventRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public void execute(ProcessRevenueCatWebhookCommand command) {
        if (!mobileWebhookVerifierPort.verifyAuthorizationHeader(command.authorizationHeader())) {
            log.warn("Invalid RevenueCat webhook authorization received");
            throw new DomainException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_WEBHOOK_SIGNATURE",
                    "RevenueCat webhook authorization verification failed"
            );
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(command.rawPayload());
        } catch (Exception e) {
            log.error("Failed to parse RevenueCat webhook JSON payload", e);
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_PAYLOAD", "Payload is not valid JSON");
        }

        if (root == null || !root.isObject()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_PAYLOAD", "Payload must be a JSON object");
        }

        JsonNode eventNode = root.get("event");
        if (eventNode == null || !eventNode.isObject()) {
            throw new DomainException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_PAYLOAD",
                    "RevenueCat webhook payload missing event object"
            );
        }

        String eventId = textOrNull(eventNode, "id");
        if (eventId == null || eventId.isBlank()) {
            throw new DomainException(
                    HttpStatus.BAD_REQUEST,
                    "MISSING_EVENT_ID",
                    "RevenueCat webhook payload missing event ID"
            );
        }

        String providerEventId = PROVIDER_EVENT_PREFIX + eventId;

        if (subscriptionEventRepository.existsByProviderEventId(providerEventId)) {
            log.info("Duplicate RevenueCat webhook event ignored: {}", providerEventId);
            return;
        }

        String eventType = textOrDefault(eventNode, "type", "UNKNOWN").toUpperCase(Locale.ROOT);

        if ("TEST".equals(eventType)) {
            if (recordEvent(null, providerEventId, eventType, command.rawPayload())) {
                log.info("RevenueCat TEST webhook event received: {}", providerEventId);
            }
            return;
        }

        UUID userId = resolveUserId(eventNode);
        if (userId == null || userRepository.findById(userId).isEmpty()) {
            recordEvent(null, providerEventId, eventType, command.rawPayload());
            log.warn("RevenueCat webhook event {} ignored: user not found (userId={}, eventId={})",
                    eventType, userId, providerEventId);
            return;
        }

        Optional<Subscription> existingSubscription = subscriptionRepository.findByUserId(userId);
        if (!HANDLED_EVENT_TYPES.contains(eventType)) {
            recordEvent(
                    existingSubscription.map(Subscription::getId).orElse(null),
                    providerEventId,
                    eventType,
                    command.rawPayload()
            );
            log.debug("Unhandled RevenueCat webhook event type: {}", eventType);
            return;
        }

        SubscriptionProvider provider = resolveProvider(eventNode);
        String externalId = resolveExternalId(eventNode, eventId);
        boolean hasExplicitExpiration = eventNode.hasNonNull("expiration_at_ms");
        Instant expiresAt = hasExplicitExpiration
                ? Instant.ofEpochMilli(eventNode.get("expiration_at_ms").asLong())
                : Instant.now().plus(30, ChronoUnit.DAYS);

        Subscription subscription = existingSubscription.orElseGet(() -> {
            Subscription pending = Subscription.createPending(
                    userId,
                    provider,
                    externalId,
                    SubscriptionPlan.PREMIUM
            );
            subscriptionRepository.save(pending);
            return pending;
        });

        if (!recordEvent(subscription.getId(), providerEventId, eventType, command.rawPayload())) {
            return;
        }

        applyEventToSubscription(
                subscription,
                eventType,
                eventNode,
                provider,
                externalId,
                expiresAt,
                hasExplicitExpiration
        );
    }

    private void applyEventToSubscription(
            Subscription subscription,
            String eventType,
            JsonNode eventNode,
            SubscriptionProvider provider,
            String externalId,
            Instant expiresAt,
            boolean hasExplicitExpiration
    ) {
        switch (eventType) {
            case "INITIAL_PURCHASE", "NON_RENEWING_PURCHASE", "UNCANCELLATION", "PRODUCT_CHANGE" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.activate(expiresAt);
                subscriptionRepository.save(subscription);
                eventPublisher.publishEvent(new SubscriptionActivatedEvent(
                        subscription.getId(),
                        subscription.getUserId(),
                        subscription.getPlan(),
                        subscription.getExpiresAt()
                ));
                log.info("RevenueCat subscription activated: id={}, userId={}, provider={}, eventType={}",
                        subscription.getId(), subscription.getUserId(), provider, eventType);
            }
            case "RENEWAL" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.renew(expiresAt);
                subscriptionRepository.save(subscription);
                eventPublisher.publishEvent(new SubscriptionActivatedEvent(
                        subscription.getId(),
                        subscription.getUserId(),
                        subscription.getPlan(),
                        subscription.getExpiresAt()
                ));
                log.info("RevenueCat subscription renewed: id={}, userId={}, provider={}, expiresAt={}",
                        subscription.getId(), subscription.getUserId(), provider, expiresAt);
            }
            case "BILLING_ISSUE" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.markPastDue();
                subscriptionRepository.save(subscription);
                log.warn("RevenueCat subscription marked PAST_DUE: id={}, userId={}, provider={}",
                        subscription.getId(), subscription.getUserId(), provider);
            }
            case "CANCELLATION" -> {
                String cancelReason = textOrNull(eventNode, "cancel_reason");
                boolean immediateCancel = "CUSTOMER_SUPPORT".equalsIgnoreCase(cancelReason)
                        || !hasExplicitExpiration
                        || !expiresAt.isAfter(Instant.now());

                if (immediateCancel) {
                    subscription.cancel();
                    subscriptionRepository.save(subscription);
                    eventPublisher.publishEvent(new SubscriptionCanceledEvent(
                            subscription.getId(),
                            subscription.getUserId()
                    ));
                    log.info("RevenueCat subscription canceled immediately: id={}, userId={}, reason={}",
                            subscription.getId(), subscription.getUserId(), cancelReason);
                } else {
                    subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                    subscription.setExpiresAt(expiresAt);
                    subscriptionRepository.save(subscription);
                    log.info("RevenueCat auto-renew disabled; keeping access until {}: id={}, userId={}, reason={}",
                            expiresAt, subscription.getId(), subscription.getUserId(), cancelReason);
                }
            }
            case "EXPIRATION" -> {
                subscription.expire();
                subscriptionRepository.save(subscription);
                eventPublisher.publishEvent(new SubscriptionCanceledEvent(
                        subscription.getId(),
                        subscription.getUserId()
                ));
                log.info("RevenueCat subscription expired: id={}, userId={}",
                        subscription.getId(), subscription.getUserId());
            }
            default -> log.debug("Unhandled RevenueCat webhook event type: {}", eventType);
        }
    }

    private boolean recordEvent(UUID subscriptionId, String providerEventId, String eventType, String rawPayload) {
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
            log.info("Duplicate RevenueCat webhook event ignored (concurrent): {}", providerEventId);
            return false;
        }
    }

    private UUID resolveUserId(JsonNode eventNode) {
        UUID appUserId = parseUuid(textOrNull(eventNode, "app_user_id"));
        if (appUserId != null) {
            return appUserId;
        }
        UUID originalAppUserId = parseUuid(textOrNull(eventNode, "original_app_user_id"));
        if (originalAppUserId != null) {
            return originalAppUserId;
        }
        JsonNode aliases = eventNode.get("aliases");
        if (aliases != null && aliases.isArray()) {
            for (JsonNode alias : aliases) {
                if (alias != null && alias.isTextual()) {
                    UUID parsed = parseUuid(alias.asText());
                    if (parsed != null) {
                        return parsed;
                    }
                }
            }
        }
        return null;
    }

    private SubscriptionProvider resolveProvider(JsonNode eventNode) {
        String store = textOrNull(eventNode, "store");
        if (store == null) {
            return SubscriptionProvider.REVENUECAT;
        }
        return switch (store.toUpperCase(Locale.ROOT)) {
            case "APP_STORE", "MAC_APP_STORE" -> SubscriptionProvider.APPLE_APP_STORE;
            case "PLAY_STORE" -> SubscriptionProvider.GOOGLE_PLAY;
            default -> SubscriptionProvider.REVENUECAT;
        };
    }

    private String resolveExternalId(JsonNode eventNode, String eventId) {
        String originalTransactionId = textOrNull(eventNode, "original_transaction_id");
        if (originalTransactionId != null) {
            return originalTransactionId;
        }
        String transactionId = textOrNull(eventNode, "transaction_id");
        if (transactionId != null) {
            return transactionId;
        }
        return eventId;
    }

    private UUID parseUuid(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(value.trim());
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private String textOrNull(JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return null;
        }
        String value = node.get(field).asText();
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private String textOrDefault(JsonNode node, String field, String defaultValue) {
        String value = textOrNull(node, field);
        return value != null ? value : defaultValue;
    }
}

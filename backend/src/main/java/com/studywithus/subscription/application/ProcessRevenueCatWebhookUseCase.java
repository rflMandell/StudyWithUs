package com.studywithus.subscription.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.domain.MobileWebhookVerifierPort;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionCanceledEvent;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionEventRepository;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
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
            "SUBSCRIPTION_EXTENDED",
            "TEMPORARY_ENTITLEMENT_GRANT",
            "REFUND_REVERSED",
            "RENEWAL",
            "BILLING_ISSUE",
            "CANCELLATION",
            "EXPIRATION",
            "SUBSCRIPTION_PAUSED"
    );
    private static final Set<String> NEGATIVE_EVENT_TYPES = Set.of(
            "EXPIRATION",
            "CANCELLATION",
            "BILLING_ISSUE",
            "SUBSCRIPTION_PAUSED"
    );

    private final MobileWebhookVerifierPort mobileWebhookVerifierPort;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionEventRepository subscriptionEventRepository;
    private final SubscriptionEventRecorder subscriptionEventRecorder;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${subscription.revenuecat.entitlement-id:premium}")
    private String configuredEntitlementId = "premium";

    @Value("${subscription.revenuecat.allow-sandbox:true}")
    private boolean allowSandbox = true;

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
            if (subscriptionEventRecorder.recordIfAbsent(null, providerEventId, eventType, command.rawPayload())) {
                log.info("RevenueCat TEST webhook event received: {}", providerEventId);
            }
            return;
        }

        SubscriptionEnvironment environment = SubscriptionEnvironment.fromString(textOrNull(eventNode, "environment"));
        if (environment == SubscriptionEnvironment.SANDBOX && !allowSandbox) {
            subscriptionEventRecorder.recordIfAbsent(null, providerEventId, eventType, command.rawPayload());
            log.info("RevenueCat SANDBOX event ignored (sandbox disabled): eventId={}, eventType={}",
                    providerEventId, eventType);
            return;
        }

        if ("TRANSFER".equals(eventType)) {
            handleTransferEvent(eventNode, eventId, providerEventId, environment, command.rawPayload());
            return;
        }

        UUID userId = resolveUserId(eventNode);
        if (userId == null || userRepository.findById(userId).isEmpty()) {
            subscriptionEventRecorder.recordIfAbsent(null, providerEventId, eventType, command.rawPayload());
            log.warn("RevenueCat webhook event {} ignored: user not found (userId={}, eventId={})",
                    eventType, userId, providerEventId);
            return;
        }

        Optional<Subscription> existingSubscription = subscriptionRepository.findByUserId(userId);
        UUID existingSubId = existingSubscription.map(Subscription::getId).orElse(null);

        if (!HANDLED_EVENT_TYPES.contains(eventType)) {
            subscriptionEventRecorder.recordIfAbsent(existingSubId, providerEventId, eventType, command.rawPayload());
            log.debug("Unhandled RevenueCat webhook event type: {}", eventType);
            return;
        }

        if (!matchesConfiguredEntitlement(eventNode)) {
            subscriptionEventRecorder.recordIfAbsent(existingSubId, providerEventId, eventType, command.rawPayload());
            log.info("RevenueCat event {} ignored: entitlement mismatch (configured={}, eventId={})",
                    eventType, configuredEntitlementId, providerEventId);
            return;
        }

        SubscriptionProvider provider = resolveProvider(eventNode);
        String externalId = resolveExternalId(eventNode, eventId);
        String productId = resolveProductId(eventNode);
        SubscriptionBillingPeriod billingPeriod = SubscriptionBillingPeriod.fromProductId(productId);
        String managementUrl = textOrNull(eventNode, "management_url");
        Instant eventTimestamp = extractInstant(eventNode, "event_timestamp_ms");
        Instant gracePeriodExpiresAt = extractInstant(eventNode, "grace_period_expiration_at_ms");
        boolean hasExplicitExpiration = eventNode.hasNonNull("expiration_at_ms");
        Instant expiresAt = hasExplicitExpiration
                ? Instant.ofEpochMilli(eventNode.get("expiration_at_ms").asLong())
                : Instant.now().plus(30, ChronoUnit.DAYS);

        if (!subscriptionEventRecorder.recordIfAbsent(existingSubId, providerEventId, eventType, command.rawPayload())) {
            return;
        }

        if (existingSubscription.isPresent()
                && NEGATIVE_EVENT_TYPES.contains(eventType)
                && shouldIgnoreNegativeEvent(existingSubscription.get(), provider, eventTimestamp, eventType, providerEventId)) {
            return;
        }

        boolean isNewSubscription = existingSubscription.isEmpty();
        Subscription subscription = existingSubscription.orElseGet(() -> Subscription.createPending(
                userId,
                provider,
                externalId,
                SubscriptionPlan.PREMIUM
        ));

        applyEventToSubscription(
                subscription,
                eventType,
                eventNode,
                provider,
                externalId,
                productId,
                billingPeriod,
                environment,
                managementUrl,
                eventTimestamp,
                gracePeriodExpiresAt,
                expiresAt,
                hasExplicitExpiration
        );

        if (isNewSubscription) {
            subscriptionEventRepository.findByProviderEventId(providerEventId).ifPresent(evt -> {
                if (evt.getSubscriptionId() == null) {
                    evt.setSubscriptionId(subscription.getId());
                    subscriptionEventRepository.save(evt);
                }
            });
        }
    }

    private void handleTransferEvent(
            JsonNode eventNode,
            String eventId,
            String providerEventId,
            SubscriptionEnvironment environment,
            String rawPayload
    ) {
        List<UUID> fromUserIds = parseValidExistingUserIds(eventNode.get("transferred_from"));
        List<UUID> toUserIds = parseValidExistingUserIds(eventNode.get("transferred_to"));
        Set<UUID> destinationSet = new LinkedHashSet<>(toUserIds);

        if (!subscriptionEventRecorder.recordIfAbsent(null, providerEventId, "TRANSFER", rawPayload)) {
            return;
        }

        if (toUserIds.isEmpty() && fromUserIds.isEmpty()) {
            log.warn("RevenueCat TRANSFER event {} had no valid existing users", providerEventId);
            return;
        }

        Subscription activeSource = null;
        for (UUID fromUserId : fromUserIds) {
            Optional<Subscription> srcOpt = subscriptionRepository.findByUserId(fromUserId);
            if (srcOpt.isPresent()) {
                Subscription src = srcOpt.get();
                if (src.isManagedExternally() && src.isActive()) {
                    activeSource = src;
                    break;
                }
            }
        }

        boolean hasExplicitExpiration = eventNode.hasNonNull("expiration_at_ms");
        Instant transferredExpiresAt = hasExplicitExpiration
                ? Instant.ofEpochMilli(eventNode.get("expiration_at_ms").asLong())
                : (activeSource != null && activeSource.getExpiresAt() != null
                        ? activeSource.getExpiresAt()
                        : Instant.now().plus(30, ChronoUnit.DAYS));

        SubscriptionProvider transferredProvider = eventNode.hasNonNull("store")
                ? resolveProvider(eventNode)
                : (activeSource != null ? activeSource.getProvider() : SubscriptionProvider.REVENUECAT);
        String transferredExternalId = (eventNode.hasNonNull("original_transaction_id")
                || eventNode.hasNonNull("transaction_id"))
                ? resolveExternalId(eventNode, eventId)
                : (activeSource != null ? activeSource.getExternalId() : eventId);
        String transferredProductId = resolveProductId(eventNode);
        if (transferredProductId == null && activeSource != null) {
            transferredProductId = activeSource.getProductId();
        }
        String transferredEntitlementId = resolveEntitlementId(eventNode);
        if (transferredEntitlementId == null && activeSource != null) {
            transferredEntitlementId = activeSource.getEntitlementId();
        }
        if (transferredEntitlementId == null) {
            transferredEntitlementId = configuredEntitlementId;
        }
        SubscriptionBillingPeriod transferredBillingPeriod = transferredProductId != null
                ? SubscriptionBillingPeriod.fromProductId(transferredProductId)
                : (activeSource != null ? activeSource.getBillingPeriod() : SubscriptionBillingPeriod.UNKNOWN);
        SubscriptionEnvironment transferredEnvironment = environment != null
                ? environment
                : (activeSource != null ? activeSource.getEnvironment() : null);
        String transferredManagementUrl = textOrNull(eventNode, "management_url");
        if (transferredManagementUrl == null && activeSource != null) {
            transferredManagementUrl = activeSource.getManagementUrl();
        }
        Instant eventTimestamp = extractInstant(eventNode, "event_timestamp_ms");

        // Revoke source subscriptions only if externally managed and not also in destination
        for (UUID fromUserId : fromUserIds) {
            if (destinationSet.contains(fromUserId)) {
                continue;
            }
            subscriptionRepository.findByUserId(fromUserId).ifPresent(src -> {
                if (!src.isManagedExternally()) {
                    log.info("Skipping TRANSFER revocation for non-external subscription: userId={}, provider={}",
                            fromUserId, src.getProvider());
                    return;
                }
                if (src.isActive()) {
                    src.expire();
                    subscriptionRepository.save(src);
                    eventPublisher.publishEvent(new SubscriptionCanceledEvent(src.getId(), src.getUserId()));
                    log.info("RevenueCat TRANSFER revoked source subscription: id={}, userId={}",
                            src.getId(), src.getUserId());
                }
            });
        }

        // Activate destination subscriptions
        for (UUID toUserId : toUserIds) {
            Subscription dest = subscriptionRepository.findByUserId(toUserId)
                    .orElseGet(() -> Subscription.createPending(
                            toUserId,
                            transferredProvider,
                            transferredExternalId,
                            SubscriptionPlan.PREMIUM
                    ));
            dest.updateProviderDetails(transferredProvider, transferredExternalId, SubscriptionPlan.PREMIUM);
            dest.updateIapMetadata(
                    transferredProductId,
                    transferredEntitlementId,
                    transferredBillingPeriod,
                    transferredEnvironment,
                    transferredManagementUrl,
                    eventTimestamp
            );
            dest.activate(transferredExpiresAt);
            subscriptionRepository.save(dest);
            eventPublisher.publishEvent(new SubscriptionActivatedEvent(
                    dest.getId(),
                    dest.getUserId(),
                    dest.getPlan(),
                    dest.getExpiresAt()
            ));
            log.info("RevenueCat TRANSFER activated destination subscription: id={}, userId={}, provider={}",
                    dest.getId(), dest.getUserId(), transferredProvider);
        }
    }

    private boolean shouldIgnoreNegativeEvent(
            Subscription existing,
            SubscriptionProvider incomingProvider,
            Instant eventTimestamp,
            String eventType,
            String providerEventId
    ) {
        if (existing.isActive()
                && existing.getProvider() != null
                && incomingProvider != null
                && existing.getProvider() != incomingProvider) {
            log.info("Ignoring RevenueCat {} event {} for userId={}: active subscription belongs to provider {} (incoming {})",
                    eventType, providerEventId, existing.getUserId(), existing.getProvider(), incomingProvider);
            return true;
        }
        if (eventTimestamp != null
                && existing.getLastEventAt() != null
                && eventTimestamp.isBefore(existing.getLastEventAt())) {
            log.info("Ignoring out-of-order RevenueCat {} event {} for userId={}: eventAt={} < lastEventAt={}",
                    eventType, providerEventId, existing.getUserId(), eventTimestamp, existing.getLastEventAt());
            return true;
        }
        return false;
    }

    private void applyEventToSubscription(
            Subscription subscription,
            String eventType,
            JsonNode eventNode,
            SubscriptionProvider provider,
            String externalId,
            String productId,
            SubscriptionBillingPeriod billingPeriod,
            SubscriptionEnvironment environment,
            String managementUrl,
            Instant eventTimestamp,
            Instant gracePeriodExpiresAt,
            Instant expiresAt,
            boolean hasExplicitExpiration
    ) {
        String effectiveEntitlementId = Optional.ofNullable(resolveEntitlementId(eventNode))
                .orElse(configuredEntitlementId);

        switch (eventType) {
            case "INITIAL_PURCHASE",
                 "NON_RENEWING_PURCHASE",
                 "UNCANCELLATION",
                 "PRODUCT_CHANGE",
                 "TEMPORARY_ENTITLEMENT_GRANT",
                 "REFUND_REVERSED" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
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
            case "SUBSCRIPTION_EXTENDED" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
                if (subscription.isActive()) {
                    subscription.renew(expiresAt);
                } else {
                    subscription.activate(expiresAt);
                }
                subscriptionRepository.save(subscription);
                eventPublisher.publishEvent(new SubscriptionActivatedEvent(
                        subscription.getId(),
                        subscription.getUserId(),
                        subscription.getPlan(),
                        subscription.getExpiresAt()
                ));
                log.info("RevenueCat subscription extended: id={}, userId={}, provider={}, expiresAt={}",
                        subscription.getId(), subscription.getUserId(), provider, expiresAt);
            }
            case "RENEWAL" -> {
                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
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
                Instant now = Instant.now();
                Instant effectiveGrace = gracePeriodExpiresAt;
                if (effectiveGrace == null && hasExplicitExpiration && expiresAt.isAfter(now)) {
                    effectiveGrace = expiresAt;
                } else if (effectiveGrace == null
                        && subscription.getExpiresAt() != null
                        && subscription.getExpiresAt().isAfter(now)) {
                    effectiveGrace = subscription.getExpiresAt();
                }

                subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
                subscription.markPastDue(effectiveGrace);
                subscriptionRepository.save(subscription);
                log.warn("RevenueCat subscription marked PAST_DUE: id={}, userId={}, provider={}, graceUntil={}",
                        subscription.getId(), subscription.getUserId(), provider, effectiveGrace);
            }
            case "CANCELLATION" -> {
                String cancelReason = textOrNull(eventNode, "cancel_reason");
                boolean immediateCancel = "CUSTOMER_SUPPORT".equalsIgnoreCase(cancelReason)
                        || !hasExplicitExpiration
                        || !expiresAt.isAfter(Instant.now());

                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );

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
                    subscription.markAutoRenewDisabled(expiresAt);
                    subscriptionRepository.save(subscription);
                    log.info("RevenueCat auto-renew disabled; keeping access until {}: id={}, userId={}, reason={}",
                            expiresAt, subscription.getId(), subscription.getUserId(), cancelReason);
                }
            }
            case "SUBSCRIPTION_PAUSED" -> {
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
                if (hasExplicitExpiration && expiresAt.isAfter(Instant.now())) {
                    subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
                    subscription.markAutoRenewDisabled(expiresAt);
                    subscriptionRepository.save(subscription);
                    log.info("RevenueCat subscription paused; keeping access until {}: id={}, userId={}",
                            expiresAt, subscription.getId(), subscription.getUserId());
                } else {
                    subscription.expire();
                    subscriptionRepository.save(subscription);
                    eventPublisher.publishEvent(new SubscriptionCanceledEvent(
                            subscription.getId(),
                            subscription.getUserId()
                    ));
                    log.info("RevenueCat subscription paused and expired immediately: id={}, userId={}",
                            subscription.getId(), subscription.getUserId());
                }
            }
            case "EXPIRATION" -> {
                subscription.updateIapMetadata(
                        productId,
                        effectiveEntitlementId,
                        billingPeriod,
                        environment,
                        managementUrl,
                        eventTimestamp
                );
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

    private boolean matchesConfiguredEntitlement(JsonNode eventNode) {
        JsonNode entitlementIds = eventNode.get("entitlement_ids");
        boolean hasArray = entitlementIds != null && entitlementIds.isArray() && !entitlementIds.isEmpty();
        if (hasArray) {
            for (JsonNode item : entitlementIds) {
                if (item != null && item.isTextual()
                        && configuredEntitlementId.equalsIgnoreCase(item.asText().trim())) {
                    return true;
                }
            }
            return false;
        }

        String singleEntitlement = textOrNull(eventNode, "entitlement_id");
        if (singleEntitlement != null) {
            return configuredEntitlementId.equalsIgnoreCase(singleEntitlement);
        }

        // Backwards compatibility with minimal payloads that omit entitlement fields
        return true;
    }

    private String resolveEntitlementId(JsonNode eventNode) {
        JsonNode entitlementIds = eventNode.get("entitlement_ids");
        if (entitlementIds != null && entitlementIds.isArray()) {
            for (JsonNode item : entitlementIds) {
                if (item != null && item.isTextual()
                        && configuredEntitlementId.equalsIgnoreCase(item.asText().trim())) {
                    return configuredEntitlementId;
                }
            }
        }
        return textOrNull(eventNode, "entitlement_id");
    }

    private String resolveProductId(JsonNode eventNode) {
        String newProductId = textOrNull(eventNode, "new_product_id");
        if (newProductId != null) {
            return newProductId;
        }
        return textOrNull(eventNode, "product_id");
    }

    private List<UUID> parseValidExistingUserIds(JsonNode arrayNode) {
        if (arrayNode == null || !arrayNode.isArray()) {
            return List.of();
        }
        Set<UUID> unique = new LinkedHashSet<>();
        for (JsonNode item : arrayNode) {
            if (item != null && item.isTextual()) {
                UUID parsed = parseUuid(item.asText());
                if (parsed != null && userRepository.findById(parsed).isPresent()) {
                    unique.add(parsed);
                }
            }
        }
        return new ArrayList<>(unique);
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
            case "STRIPE" -> SubscriptionProvider.STRIPE;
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

    private Instant extractInstant(JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return null;
        }
        return Instant.ofEpochMilli(node.get(field).asLong());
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

package com.studywithus.subscription.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.domain.RevenueCatApiPort;
import com.studywithus.subscription.domain.RevenueCatSubscriberSnapshot;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
public class RevenueCatRestApiAdapter implements RevenueCatApiPort {

    private final String apiKey;
    private final String baseUrl;
    private final String entitlementId;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public RevenueCatRestApiAdapter(
            @Value("${subscription.revenuecat.api-key:}") String apiKey,
            @Value("${subscription.revenuecat.base-url:https://api.revenuecat.com}") String baseUrl,
            @Value("${subscription.revenuecat.entitlement-id:premium}") String entitlementId,
            ObjectMapper objectMapper
    ) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.baseUrl = (baseUrl != null ? baseUrl.trim() : "https://api.revenuecat.com").replaceAll("/+$", "");
        this.entitlementId = (entitlementId != null && !entitlementId.isBlank()) ? entitlementId.trim() : "premium";
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    @Override
    public boolean isConfigured() {
        return !apiKey.isBlank();
    }

    @Override
    public Optional<RevenueCatSubscriberSnapshot> fetchSubscriber(UUID userId) {
        if (!isConfigured() || userId == null) {
            return Optional.empty();
        }

        String encodedUserId = URLEncoder.encode(userId.toString(), StandardCharsets.UTF_8);
        URI uri = URI.create(baseUrl + "/v1/subscribers/" + encodedUserId);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(uri)
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + apiKey)
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.warn("RevenueCat API request interrupted for userId={}", userId, ex);
            throw new DomainException(HttpStatus.BAD_GATEWAY, "REVENUECAT_SYNC_FAILED",
                    "Não foi possível sincronizar a assinatura com o provedor no momento.");
        } catch (Exception ex) {
            log.warn("RevenueCat API request failed for userId={}: {}", userId, ex.getMessage());
            throw new DomainException(HttpStatus.BAD_GATEWAY, "REVENUECAT_SYNC_FAILED",
                    "Não foi possível sincronizar a assinatura com o provedor no momento.");
        }

        int statusCode = response.statusCode();
        if (statusCode == 404) {
            return Optional.empty();
        }
        if (statusCode < 200 || statusCode >= 300) {
            log.warn("RevenueCat API returned HTTP {} for userId={}", statusCode, userId);
            throw new DomainException(HttpStatus.BAD_GATEWAY, "REVENUECAT_SYNC_FAILED",
                    "Não foi possível sincronizar a assinatura com o provedor no momento.");
        }

        try {
            return parseSubscriberResponse(response.body());
        } catch (Exception ex) {
            log.warn("Failed to parse RevenueCat subscriber response for userId={}: {}", userId, ex.getMessage());
            throw new DomainException(HttpStatus.BAD_GATEWAY, "REVENUECAT_SYNC_FAILED",
                    "Resposta inválida ao sincronizar a assinatura com o provedor.");
        }
    }

    private Optional<RevenueCatSubscriberSnapshot> parseSubscriberResponse(String body) throws Exception {
        JsonNode root = objectMapper.readTree(body);
        JsonNode subscriber = root != null ? root.get("subscriber") : null;
        if (subscriber == null || !subscriber.isObject()) {
            return Optional.empty();
        }

        String managementUrl = textOrNull(subscriber, "management_url");
        JsonNode entitlements = subscriber.get("entitlements");
        JsonNode entitlement = (entitlements != null && entitlements.isObject())
                ? entitlements.get(entitlementId)
                : null;

        if (entitlement == null || !entitlement.isObject()) {
            return Optional.of(new RevenueCatSubscriberSnapshot(
                    false,
                    entitlementId,
                    null,
                    SubscriptionProvider.REVENUECAT,
                    null,
                    null,
                    null,
                    false,
                    null,
                    managementUrl,
                    false
            ));
        }

        String productId = textOrNull(entitlement, "product_identifier");
        Instant expiresAt = parseInstant(textOrNull(entitlement, "expires_date"));
        Instant gracePeriodExpiresAt = parseInstant(textOrNull(entitlement, "grace_period_expires_date"));

        JsonNode subscriptions = subscriber.get("subscriptions");
        JsonNode subNode = (subscriptions != null && subscriptions.isObject() && productId != null)
                ? subscriptions.get(productId)
                : null;

        SubscriptionProvider provider = SubscriptionProvider.REVENUECAT;
        SubscriptionEnvironment environment = null;
        String externalId = null;
        boolean willRenew = true;
        boolean billingIssue = false;

        if (subNode != null && subNode.isObject()) {
            provider = resolveProvider(textOrNull(subNode, "store"));
            if (subNode.hasNonNull("is_sandbox")) {
                environment = subNode.get("is_sandbox").asBoolean()
                        ? SubscriptionEnvironment.SANDBOX
                        : SubscriptionEnvironment.PRODUCTION;
            }
            externalId = textOrNull(subNode, "store_transaction_id");
            if (expiresAt == null) {
                expiresAt = parseInstant(textOrNull(subNode, "expires_date"));
            }
            if (gracePeriodExpiresAt == null) {
                gracePeriodExpiresAt = parseInstant(textOrNull(subNode, "grace_period_expires_date"));
            }
            String unsubscribeDetectedAt = textOrNull(subNode, "unsubscribe_detected_at");
            willRenew = unsubscribeDetectedAt == null;
            billingIssue = textOrNull(subNode, "billing_issues_detected_at") != null;
            String subManagementUrl = textOrNull(subNode, "management_url");
            if (subManagementUrl != null) {
                managementUrl = subManagementUrl;
            }
        }

        Instant now = Instant.now();
        boolean activeByExpiry = expiresAt == null || expiresAt.isAfter(now);
        boolean activeByGrace = gracePeriodExpiresAt != null && gracePeriodExpiresAt.isAfter(now);
        boolean hasActiveEntitlement = activeByExpiry || activeByGrace;
        if (!hasActiveEntitlement) {
            willRenew = false;
        }

        return Optional.of(new RevenueCatSubscriberSnapshot(
                hasActiveEntitlement,
                entitlementId,
                productId,
                provider,
                externalId,
                expiresAt,
                gracePeriodExpiresAt,
                willRenew,
                environment,
                managementUrl,
                billingIssue
        ));
    }

    private SubscriptionProvider resolveProvider(String store) {
        if (store == null) {
            return SubscriptionProvider.REVENUECAT;
        }
        return switch (store.trim().toUpperCase(Locale.ROOT)) {
            case "APP_STORE", "MAC_APP_STORE" -> SubscriptionProvider.APPLE_APP_STORE;
            case "PLAY_STORE" -> SubscriptionProvider.GOOGLE_PLAY;
            case "STRIPE" -> SubscriptionProvider.STRIPE;
            default -> SubscriptionProvider.REVENUECAT;
        };
    }

    private Instant parseInstant(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Instant.parse(value.trim());
        } catch (DateTimeParseException ignored) {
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
}

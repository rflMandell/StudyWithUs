package com.studywithus.subscription;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.presentation.CreateCommunityRequest;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import com.studywithus.subscription.presentation.SubscriptionResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class RevenueCatWebhookIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Value("${subscription.revenuecat.webhook-secret}")
    private String revenueCatWebhookSecret;

    private static String userToken;
    private static UUID userId;
    private static Instant initialExpiresAt;
    private static String initialPurchasePayload;

    @Test
    @Order(1)
    @DisplayName("Step 1: Register FREE user, create 1st community, and block 2nd community")
    void step1_registerUserAndHitPaywall() throws Exception {
        RegisterRequest req = new RegisterRequest(
                "user_rc_mobile_test",
                "Mobile IAP User",
                "rc_mobile_test@studywithus.com",
                "password123",
                LocalDate.of(2001, 6, 15),
                "USP",
                "Engenharia",
                "Estudar mobile",
                "Bio Mobile IAP",
                "rc-mobile-device-test"
        );
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();

        AuthResponse auth = objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class);
        userToken = auth.accessToken();
        userId = auth.userId();

        mockMvc.perform(get("/api/v1/subscription")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.active").value(true));

        CreateCommunityRequest comm1 = new CreateCommunityRequest(
                "RC First Community",
                "Allowed on free tier",
                null,
                CommunityVisibility.PUBLIC,
                "America/Sao_Paulo"
        );
        mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(comm1)))
                .andExpect(status().isCreated());

        CreateCommunityRequest comm2 = new CreateCommunityRequest(
                "RC Second Community",
                "Blocked on free tier",
                null,
                CommunityVisibility.PUBLIC,
                "America/Sao_Paulo"
        );
        mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(comm2)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PAYWALL_LIMIT_EXCEEDED"));
    }

    @Test
    @Order(2)
    @DisplayName("Step 2: Reject RevenueCat webhook without or with invalid Authorization header")
    void step2_rejectUnauthorizedWebhook() throws Exception {
        String payload = """
                {
                  "event": {
                    "id": "evt_rc_unauthorized",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE"
                  }
                }
                """.formatted(userId);

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer wrong-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @Order(3)
    @DisplayName("Step 3: INITIAL_PURCHASE activates APPLE_APP_STORE PREMIUM and unlocks 2nd community")
    void step3_initialPurchaseUnlocksPremium() throws Exception {
        initialExpiresAt = Instant.ofEpochMilli(Instant.now().plus(30, ChronoUnit.DAYS).toEpochMilli());
        initialPurchasePayload = """
                {
                  "event": {
                    "id": "evt_rc_initial_it_1",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "rc_ios_orig_tx_it_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, initialExpiresAt.toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initialPurchasePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true));

        MvcResult subRes = mockMvc.perform(get("/api/v1/subscription")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("PREMIUM"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.provider").value("APPLE_APP_STORE"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();

        SubscriptionResponse sub = objectMapper.readValue(
                subRes.getResponse().getContentAsString(),
                SubscriptionResponse.class
        );
        assertThat(sub.expiresAt()).isEqualTo(initialExpiresAt);

        CreateCommunityRequest comm2 = new CreateCommunityRequest(
                "RC Second Community",
                "Unlocked after App Store purchase",
                null,
                CommunityVisibility.PUBLIC,
                "America/Sao_Paulo"
        );
        mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(comm2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("RC Second Community"));
    }

    @Test
    @Order(4)
    @DisplayName("Step 4: Resending INITIAL_PURCHASE is idempotent")
    void step4_duplicateInitialPurchaseIsIdempotent() throws Exception {
        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initialPurchasePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true));
    }

    @Test
    @Order(5)
    @DisplayName("Step 5: RENEWAL updates subscription expiresAt")
    void step5_renewalUpdatesExpiresAt() throws Exception {
        Instant renewedExpiresAt = Instant.ofEpochMilli(Instant.now().plus(60, ChronoUnit.DAYS).toEpochMilli());
        String renewalPayload = """
                {
                  "event": {
                    "id": "evt_rc_renewal_it_1",
                    "type": "RENEWAL",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "rc_ios_orig_tx_it_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, renewedExpiresAt.toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(renewalPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true));

        MvcResult subRes = mockMvc.perform(get("/api/v1/subscription")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();

        SubscriptionResponse sub = objectMapper.readValue(
                subRes.getResponse().getContentAsString(),
                SubscriptionResponse.class
        );
        assertThat(sub.expiresAt()).isEqualTo(renewedExpiresAt);
        assertThat(sub.expiresAt()).isAfter(initialExpiresAt);
    }

    @Test
    @Order(6)
    @DisplayName("Step 6: EXPIRATION marks subscription EXPIRED and inactive")
    void step6_expirationDeactivatesSubscription() throws Exception {
        String expirationPayload = """
                {
                  "event": {
                    "id": "evt_rc_expiration_it_1",
                    "type": "EXPIRATION",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "rc_ios_orig_tx_it_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, Instant.now().minus(1, ChronoUnit.MINUTES).toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(expirationPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true));

        mockMvc.perform(get("/api/v1/subscription")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"))
                .andExpect(jsonPath("$.active").value(false));
    }
}

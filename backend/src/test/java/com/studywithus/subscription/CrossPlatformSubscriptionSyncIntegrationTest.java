package com.studywithus.subscription;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.gamification.presentation.EquipCosmeticRequest;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CrossPlatformSubscriptionSyncIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Value("${subscription.revenuecat.webhook-secret}")
    private String revenueCatWebhookSecret;

    private static String userAToken;
    private static UUID userAId;
    private static String userBToken;
    private static UUID userBId;

    @Test
    @Order(1)
    @DisplayName("Step 1: Register FREE users A and B; Pro cosmetic blocked for A")
    void step1_registerUsersAndBlockProCosmetic() throws Exception {
        AuthResponse authA = registerUser("xp_sync_user_a", "xp_sync_a@studywithus.com", "xp-sync-dev-a");
        userAToken = authA.accessToken();
        userAId = authA.userId();

        AuthResponse authB = registerUser("xp_sync_user_b", "xp_sync_b@studywithus.com", "xp-sync-dev-b");
        userBToken = authB.accessToken();
        userBId = authB.userId();

        mockMvc.perform(get("/api/v1/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.premium").value(false))
                .andExpect(jsonPath("$.managedExternally").value(false));

        mockMvc.perform(patch("/api/v1/users/me/cosmetics")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new EquipCosmeticRequest("TITLE_PRO_SCHOLAR", null))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PAYWALL_PREMIUM_REQUIRED"));
    }

    @Test
    @Order(2)
    @DisplayName("Step 2: App Store purchase activates User A with full IAP metadata")
    void step2_appStorePurchaseActivatesUserA() throws Exception {
        long expiresAtMs = Instant.now().plus(30, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_xp_init_a",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "product_id": "studywithus_pro_monthly",
                    "entitlement_ids": ["premium"],
                    "environment": "PRODUCTION",
                    "management_url": "https://apps.apple.com/account/subscriptions",
                    "original_transaction_id": "xp_orig_ios_1",
                    "expiration_at_ms": %d,
                    "event_timestamp_ms": %d
                  }
                }
                """.formatted(userAId, expiresAtMs, Instant.now().toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true));

        MvcResult res = mockMvc.perform(get("/api/v1/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("PREMIUM"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.provider").value("APPLE_APP_STORE"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.premium").value(true))
                .andExpect(jsonPath("$.productId").value("studywithus_pro_monthly"))
                .andExpect(jsonPath("$.entitlementId").value("premium"))
                .andExpect(jsonPath("$.billingPeriod").value("MONTHLY"))
                .andExpect(jsonPath("$.willRenew").value(true))
                .andExpect(jsonPath("$.inGracePeriod").value(false))
                .andExpect(jsonPath("$.environment").value("PRODUCTION"))
                .andExpect(jsonPath("$.managementUrl").value("https://apps.apple.com/account/subscriptions"))
                .andExpect(jsonPath("$.managedExternally").value(true))
                .andReturn();

        SubscriptionResponse sub = objectMapper.readValue(res.getResponse().getContentAsString(), SubscriptionResponse.class);
        assertThat(sub.expiresAt()).isEqualTo(Instant.ofEpochMilli(expiresAtMs));
    }

    @Test
    @Order(3)
    @DisplayName("Step 3: Direct cancel on mobile-managed subscription returns 400 MANAGED_BY_STORE")
    void step3_cancelMobileSubscriptionRejected() throws Exception {
        mockMvc.perform(post("/api/v1/subscriptions/cancel")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MANAGED_BY_STORE"));
    }

    @Test
    @Order(4)
    @DisplayName("Step 4: PRODUCT_CHANGE upgrades User A to annual billing period")
    void step4_productChangeToAnnual() throws Exception {
        long annualExpiresMs = Instant.now().plus(365, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_xp_upgrade_a",
                    "type": "PRODUCT_CHANGE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "product_id": "studywithus_pro_monthly",
                    "new_product_id": "studywithus_pro_annual",
                    "entitlement_ids": ["premium"],
                    "environment": "PRODUCTION",
                    "original_transaction_id": "xp_orig_ios_1",
                    "expiration_at_ms": %d,
                    "event_timestamp_ms": %d
                  }
                }
                """.formatted(userAId, annualExpiresMs, Instant.now().toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productId").value("studywithus_pro_annual"))
                .andExpect(jsonPath("$.billingPeriod").value("ANNUAL"));
    }

    @Test
    @Order(5)
    @DisplayName("Step 5: BILLING_ISSUE keeps access active during grace period")
    void step5_billingIssueGracePeriod() throws Exception {
        long graceMs = Instant.now().plus(7, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_xp_billing_a",
                    "type": "BILLING_ISSUE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "entitlement_ids": ["premium"],
                    "original_transaction_id": "xp_orig_ios_1",
                    "grace_period_expiration_at_ms": %d,
                    "event_timestamp_ms": %d
                  }
                }
                """.formatted(userAId, graceMs, Instant.now().toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAST_DUE"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.premium").value(true))
                .andExpect(jsonPath("$.inGracePeriod").value(true));
    }

    @Test
    @Order(6)
    @DisplayName("Step 6: TRANSFER revokes User A and activates User B; sync works; Pro cosmetic allowed for B and blocked for A")
    void step6_transferAndCosmeticAndSync() throws Exception {
        String payload = """
                {
                  "event": {
                    "id": "evt_xp_transfer_ab",
                    "type": "TRANSFER",
                    "transferred_from": ["%s"],
                    "transferred_to": ["%s"],
                    "event_timestamp_ms": %d
                  }
                }
                """.formatted(userAId, userBId, Instant.now().toEpochMilli());

        mockMvc.perform(post("/api/v1/webhooks/subscription/revenuecat")
                        .header("Authorization", "Bearer " + revenueCatWebhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"))
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.premium").value(false));

        mockMvc.perform(post("/api/v1/subscriptions/sync")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("PREMIUM"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.premium").value(true))
                .andExpect(jsonPath("$.productId").value("studywithus_pro_annual"))
                .andExpect(jsonPath("$.billingPeriod").value("ANNUAL"));

        mockMvc.perform(patch("/api/v1/users/me/cosmetics")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new EquipCosmeticRequest("TITLE_PRO_SCHOLAR", null))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PAYWALL_PREMIUM_REQUIRED"));

        mockMvc.perform(patch("/api/v1/users/me/cosmetics")
                        .header("Authorization", "Bearer " + userBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new EquipCosmeticRequest("TITLE_PRO_SCHOLAR", "BORDER_PRO_ROYAL"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeTitle").value("Estudante Pro"))
                .andExpect(jsonPath("$.activeAvatarBorder").value("BORDER_PRO_ROYAL"));
    }

    private AuthResponse registerUser(String username, String email, String deviceId) throws Exception {
        RegisterRequest req = new RegisterRequest(
                username,
                "Test User " + username,
                email,
                "password123",
                LocalDate.of(2000, 1, 10),
                "USP",
                "Computação",
                "Estudar",
                "Bio",
                deviceId
        );
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class);
    }
}

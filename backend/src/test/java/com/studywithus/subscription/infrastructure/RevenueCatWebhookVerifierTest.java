package com.studywithus.subscription.infrastructure;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RevenueCatWebhookVerifierTest {

    private static final String SECRET = "rc_secret_2026_test";

    @Test
    @DisplayName("Should accept valid Bearer authorization header")
    void shouldAcceptValidBearerHeader() {
        var verifier = new RevenueCatWebhookVerifier(SECRET);

        assertThat(verifier.verifyAuthorizationHeader("Bearer " + SECRET)).isTrue();
        assertThat(verifier.verifyAuthorizationHeader("bearer " + SECRET)).isTrue();
        assertThat(verifier.verifyAuthorizationHeader("  BEARER   " + SECRET + "  ")).isTrue();
    }

    @Test
    @DisplayName("Should accept valid raw authorization header")
    void shouldAcceptValidRawHeader() {
        var verifier = new RevenueCatWebhookVerifier(SECRET);

        assertThat(verifier.verifyAuthorizationHeader(SECRET)).isTrue();
        assertThat(verifier.verifyAuthorizationHeader("  " + SECRET + "  ")).isTrue();
    }

    @Test
    @DisplayName("Should reject invalid secret")
    void shouldRejectInvalidSecret() {
        var verifier = new RevenueCatWebhookVerifier(SECRET);

        assertThat(verifier.verifyAuthorizationHeader("Bearer wrong_secret")).isFalse();
        assertThat(verifier.verifyAuthorizationHeader("wrong_secret")).isFalse();
    }

    @Test
    @DisplayName("Should reject missing or blank authorization header")
    void shouldRejectMissingOrBlankHeader() {
        var verifier = new RevenueCatWebhookVerifier(SECRET);

        assertThat(verifier.verifyAuthorizationHeader(null)).isFalse();
        assertThat(verifier.verifyAuthorizationHeader("")).isFalse();
        assertThat(verifier.verifyAuthorizationHeader("   ")).isFalse();
        assertThat(verifier.verifyAuthorizationHeader("Bearer   ")).isFalse();
    }

    @Test
    @DisplayName("Should reject when server secret is unconfigured or blank")
    void shouldRejectWhenServerSecretIsBlank() {
        assertThat(new RevenueCatWebhookVerifier(null).verifyAuthorizationHeader("Bearer " + SECRET)).isFalse();
        assertThat(new RevenueCatWebhookVerifier("").verifyAuthorizationHeader("Bearer " + SECRET)).isFalse();
        assertThat(new RevenueCatWebhookVerifier("   ").verifyAuthorizationHeader("Bearer " + SECRET)).isFalse();
    }
}

package com.studywithus.identity.infrastructure;

import com.studywithus.identity.application.OAuthUserInfo;
import com.studywithus.identity.domain.OAuthProvider;
import com.studywithus.shared.domain.DomainException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OidcIdTokenVerifierTest {

    private static final String GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
    private static final String APPLE_JWKS_URI = "https://appleid.apple.com/auth/keys";
    private static final String GOOGLE_CLIENT_ID = "google-client-123.apps.googleusercontent.com";
    private static final String APPLE_CLIENT_ID = "com.studywithus.app";

    private static KeyPair primaryKeyPair;
    private static KeyPair rotatedKeyPair;
    private static KeyPair rogueKeyPair;

    @Mock
    private JwksKeyProvider jwksKeyProvider;

    private OidcIdTokenVerifier verifier;

    @BeforeAll
    static void initKeys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        primaryKeyPair = generator.generateKeyPair();
        rotatedKeyPair = generator.generateKeyPair();
        rogueKeyPair = generator.generateKeyPair();
    }

    @BeforeEach
    void setUp() {
        verifier = new OidcIdTokenVerifier(
                jwksKeyProvider,
                GOOGLE_CLIENT_ID,
                GOOGLE_JWKS_URI,
                APPLE_CLIENT_ID,
                APPLE_JWKS_URI
        );
    }

    @Test
    @DisplayName("Should verify valid Google RS256 ID token and extract claims")
    void verifyValidGoogleToken() {
        when(jwksKeyProvider.fetchKeys(GOOGLE_JWKS_URI))
                .thenReturn(Map.of("kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant now = Instant.now();
        String idToken = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("https://accounts.google.com")
                .subject("google-sub-123")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "alice@example.com")
                .claim("email_verified", true)
                .claim("name", "Alice Study")
                .claim("picture", "https://cdn.example.com/alice.png")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        OAuthUserInfo info = verifier.verify(OAuthProvider.GOOGLE, idToken);

        assertThat(info.provider()).isEqualTo(OAuthProvider.GOOGLE);
        assertThat(info.providerUserId()).isEqualTo("google-sub-123");
        assertThat(info.email()).isEqualTo("alice@example.com");
        assertThat(info.emailVerified()).isTrue();
        assertThat(info.name()).isEqualTo("Alice Study");
        assertThat(info.avatarUrl()).isEqualTo("https://cdn.example.com/alice.png");
    }

    @Test
    @DisplayName("Should verify valid Apple RS256 ID token with string email_verified claim")
    void verifyValidAppleTokenWithStringEmailVerified() {
        when(jwksKeyProvider.fetchKeys(APPLE_JWKS_URI))
                .thenReturn(Map.of("apple-kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant now = Instant.now();
        String idToken = Jwts.builder()
                .header().keyId("apple-kid-1").and()
                .issuer("https://appleid.apple.com")
                .subject("apple-sub-456")
                .audience().add(APPLE_CLIENT_ID).and()
                .claim("email", "bob@privaterelay.appleid.com")
                .claim("email_verified", "true")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        OAuthUserInfo info = verifier.verify(OAuthProvider.APPLE, idToken);

        assertThat(info.provider()).isEqualTo(OAuthProvider.APPLE);
        assertThat(info.providerUserId()).isEqualTo("apple-sub-456");
        assertThat(info.email()).isEqualTo("bob@privaterelay.appleid.com");
        assertThat(info.emailVerified()).isTrue();
        assertThat(info.name()).isNull();
    }

    @Test
    @DisplayName("Should reject token signed with different private key (tampered signature)")
    void rejectTamperedSignature() {
        when(jwksKeyProvider.fetchKeys(GOOGLE_JWKS_URI))
                .thenReturn(Map.of("kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant now = Instant.now();
        String idToken = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("https://accounts.google.com")
                .subject("google-sub-123")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "alice@example.com")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(rogueKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        assertThatThrownBy(() -> verifier.verify(OAuthProvider.GOOGLE, idToken))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_OAUTH_TOKEN");
                });
    }

    @Test
    @DisplayName("Should reject expired token")
    void rejectExpiredToken() {
        when(jwksKeyProvider.fetchKeys(GOOGLE_JWKS_URI))
                .thenReturn(Map.of("kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant past = Instant.now().minusSeconds(600);
        String idToken = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("https://accounts.google.com")
                .subject("google-sub-123")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .issuedAt(Date.from(past.minusSeconds(3600)))
                .expiration(Date.from(past))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        assertThatThrownBy(() -> verifier.verify(OAuthProvider.GOOGLE, idToken))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_OAUTH_TOKEN");
                });
    }

    @Test
    @DisplayName("Should reject token with invalid issuer")
    void rejectInvalidIssuer() {
        when(jwksKeyProvider.fetchKeys(GOOGLE_JWKS_URI))
                .thenReturn(Map.of("kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant now = Instant.now();
        String idToken = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("https://evil.example.com")
                .subject("google-sub-123")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        assertThatThrownBy(() -> verifier.verify(OAuthProvider.GOOGLE, idToken))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_OAUTH_TOKEN");
                });
    }

    @Test
    @DisplayName("Should reject token with invalid audience")
    void rejectInvalidAudience() {
        when(jwksKeyProvider.fetchKeys(APPLE_JWKS_URI))
                .thenReturn(Map.of("apple-kid-1", (RSAPublicKey) primaryKeyPair.getPublic()));

        Instant now = Instant.now();
        String idToken = Jwts.builder()
                .header().keyId("apple-kid-1").and()
                .issuer("https://appleid.apple.com")
                .subject("apple-sub-456")
                .audience().add("com.other.app").and()
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        assertThatThrownBy(() -> verifier.verify(OAuthProvider.APPLE, idToken))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_OAUTH_TOKEN");
                });
    }

    @Test
    @DisplayName("Should force-refresh JWKS when kid is unknown and succeed with rotated key")
    void forceRefreshJwksOnKeyRotation() {
        when(jwksKeyProvider.fetchKeys(GOOGLE_JWKS_URI))
                .thenReturn(Map.of("kid-1", (RSAPublicKey) primaryKeyPair.getPublic()))
                .thenReturn(Map.of(
                        "kid-1", (RSAPublicKey) primaryKeyPair.getPublic(),
                        "kid-2", (RSAPublicKey) rotatedKeyPair.getPublic()
                ));

        Instant now = Instant.now();
        String firstToken = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("accounts.google.com")
                .subject("google-sub-1")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "one@example.com")
                .claim("email_verified", true)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(primaryKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        String rotatedToken = Jwts.builder()
                .header().keyId("kid-2").and()
                .issuer("https://accounts.google.com")
                .subject("google-sub-2")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "two@example.com")
                .claim("email_verified", true)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(rotatedKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        assertThat(verifier.verify(OAuthProvider.GOOGLE, firstToken).providerUserId()).isEqualTo("google-sub-1");
        assertThat(verifier.verify(OAuthProvider.GOOGLE, rotatedToken).providerUserId()).isEqualTo("google-sub-2");
        verify(jwksKeyProvider, times(2)).fetchKeys(GOOGLE_JWKS_URI);
    }

    @Test
    @DisplayName("Should reject non-RSA algorithm (HS256) to prevent algorithm confusion")
    void rejectNonRsaAlgorithm() {
        SecretKey hmacKey = Keys.hmacShaKeyFor("super-secret-hmac-key-for-testing-purposes-12345".getBytes(StandardCharsets.UTF_8));
        Instant now = Instant.now();
        String hs256Token = Jwts.builder()
                .header().keyId("kid-1").and()
                .issuer("https://accounts.google.com")
                .subject("google-sub-123")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(hmacKey, Jwts.SIG.HS256)
                .compact();

        assertThatThrownBy(() -> verifier.verify(OAuthProvider.GOOGLE, hs256Token))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_OAUTH_TOKEN");
                });
    }

    @Test
    @DisplayName("Should throw 503 when OAuth provider client IDs are not configured")
    void throwServiceUnavailableWhenProviderNotConfigured() {
        OidcIdTokenVerifier unconfiguredVerifier = new OidcIdTokenVerifier(
                jwksKeyProvider,
                "",
                GOOGLE_JWKS_URI,
                "   ",
                APPLE_JWKS_URI
        );

        assertThatThrownBy(() -> unconfiguredVerifier.verify(OAuthProvider.GOOGLE, "some.jwt.token"))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(de.getCode()).isEqualTo("OAUTH_PROVIDER_NOT_CONFIGURED");
                });
    }
}

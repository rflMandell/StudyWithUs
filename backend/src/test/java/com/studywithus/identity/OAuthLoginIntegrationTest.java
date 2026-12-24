package com.studywithus.identity;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.infrastructure.JwksKeyProvider;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RefreshTokenRequest;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OAuthLoginIntegrationTest {

    private static final String TEST_KID = "test-oauth-kid-1";
    private static final String GOOGLE_CLIENT_ID = "test-google-client-id";
    private static final String APPLE_CLIENT_ID = "com.studywithus.app";

    private static KeyPair validKeyPair;
    private static KeyPair invalidKeyPair;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private JwksKeyProvider jwksKeyProvider;

    @BeforeAll
    static void initKeys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        validKeyPair = generator.generateKeyPair();
        invalidKeyPair = generator.generateKeyPair();
    }

    @BeforeEach
    void setUp() {
        when(jwksKeyProvider.fetchKeys(anyString()))
                .thenReturn(Map.of(TEST_KID, (RSAPublicKey) validKeyPair.getPublic()));
    }

    @Test
    @DisplayName("Google OAuth login should issue valid JWT, allow /users/me, and support refresh token rotation")
    void googleOAuthLoginAndRefreshFlow() throws Exception {
        Instant now = Instant.now();
        String googleIdToken = Jwts.builder()
                .header().keyId(TEST_KID).and()
                .issuer("https://accounts.google.com")
                .subject("google-integration-sub-1")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "google.oauth.integration@studywithus.test")
                .claim("email_verified", true)
                .claim("name", "Google Student")
                .claim("picture", "https://cdn.example.com/google-student.png")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(validKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        String requestBody = objectMapper.writeValueAsString(Map.of(
                "idToken", googleIdToken,
                "deviceId", "android-pixel-9"
        ));

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.email").value("google.oauth.integration@studywithus.test"))
                .andExpect(jsonPath("$.name").value("Google Student"))
                .andReturn();

        AuthResponse auth = objectMapper.readValue(loginResult.getResponse().getContentAsString(), AuthResponse.class);

        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + auth.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(auth.username()))
                .andExpect(jsonPath("$.name").value("Google Student"))
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        RefreshTokenRequest refreshRequest = new RefreshTokenRequest(auth.refreshToken(), "android-pixel-9");
        MvcResult refreshResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(refreshRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andReturn();

        AuthResponse refreshed = objectMapper.readValue(refreshResult.getResponse().getContentAsString(), AuthResponse.class);
        assertThat(refreshed.refreshToken()).isNotEqualTo(auth.refreshToken());
    }

    @Test
    @DisplayName("Apple OAuth login should accept snake_case id_token alias and issue valid JWT")
    void appleOAuthLoginWithSnakeCaseAlias() throws Exception {
        Instant now = Instant.now();
        String appleIdToken = Jwts.builder()
                .header().keyId(TEST_KID).and()
                .issuer("https://appleid.apple.com")
                .subject("apple-integration-sub-1")
                .audience().add(APPLE_CLIENT_ID).and()
                .claim("email", "apple.oauth.integration@studywithus.test")
                .claim("email_verified", "true")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(validKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        String requestBody = objectMapper.writeValueAsString(Map.of(
                "id_token", appleIdToken,
                "name", "Apple Student",
                "deviceId", "ios-iphone-16"
        ));

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/oauth/apple")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.email").value("apple.oauth.integration@studywithus.test"))
                .andExpect(jsonPath("$.name").value("Apple Student"))
                .andReturn();

        AuthResponse auth = objectMapper.readValue(loginResult.getResponse().getContentAsString(), AuthResponse.class);

        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + auth.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Apple Student"))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("Should reject tampered Google ID token with 401")
    void rejectTamperedGoogleToken() throws Exception {
        Instant now = Instant.now();
        String tamperedToken = Jwts.builder()
                .header().keyId(TEST_KID).and()
                .issuer("https://accounts.google.com")
                .subject("attacker-sub")
                .audience().add(GOOGLE_CLIENT_ID).and()
                .claim("email", "attacker@studywithus.test")
                .claim("email_verified", true)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(invalidKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();

        String requestBody = objectMapper.writeValueAsString(Map.of("id_token", tamperedToken));

        mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_OAUTH_TOKEN"));
    }
}

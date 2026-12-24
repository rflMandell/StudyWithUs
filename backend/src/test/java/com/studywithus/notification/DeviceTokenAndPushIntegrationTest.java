package com.studywithus.notification;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import com.studywithus.identity.presentation.UpdatePrivacyRequest;
import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.notification.presentation.RegisterDeviceRequest;
import com.studywithus.notification.presentation.UpdateNotificationPreferencesRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DeviceTokenAndPushIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private DeviceTokenRepository deviceTokenRepository;

    private AuthResponse registerUser(String suffix) throws Exception {
        String unique = suffix + "_" + UUID.randomUUID().toString().substring(0, 8);
        RegisterRequest req = new RegisterRequest(
                unique,
                "User " + suffix,
                unique + "@studywithus.com",
                "password123",
                LocalDate.of(1998, 5, 12),
                "USP",
                "Computação",
                "Foco",
                "Bio",
                "dev-" + unique
        );
        MvcResult result = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), AuthResponse.class);
    }

    @Test
    @DisplayName("Registers multiple devices, handles account switch, and isolates delete by owner")
    void shouldManageMultiDeviceSwitchAndDeleteIsolation() throws Exception {
        AuthResponse userA = registerUser("devA");
        AuthResponse userB = registerUser("devB");
        String iosToken = "ios-token-" + UUID.randomUUID();
        String androidToken = "android-token-" + UUID.randomUUID();

        // Register both iOS and Android devices for User A via /api/v1/notifications/devices
        mockMvc.perform(post("/api/v1/notifications/devices")
                        .header("Authorization", "Bearer " + userA.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterDeviceRequest(iosToken, "IOS", "1.0.0"))))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/notifications/devices")
                        .header("Authorization", "Bearer " + userA.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterDeviceRequest(androidToken, "ANDROID", "1.1.0"))))
                .andExpect(status().isNoContent());

        List<DeviceToken> userATokens = deviceTokenRepository.findActiveTokensByUserId(userA.userId());
        assertThat(userATokens).hasSize(2);
        assertThat(userATokens)
                .extracting(DeviceToken::getToken)
                .containsExactlyInAnyOrder(iosToken, androidToken);

        // User B logs in on User A's iOS device -> deactivates User A's token
        mockMvc.perform(post("/api/v1/notifications/devices")
                        .header("Authorization", "Bearer " + userB.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterDeviceRequest(iosToken, "IOS", "1.2.0"))))
                .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByUserIdAndToken(userA.userId(), iosToken))
                .isPresent()
                .get()
                .extracting(DeviceToken::isActive)
                .isEqualTo(false);
        assertThat(deviceTokenRepository.findByUserIdAndToken(userB.userId(), iosToken))
                .isPresent()
                .get()
                .satisfies(token -> {
                    assertThat(token.isActive()).isTrue();
                    assertThat(token.getAppVersion()).isEqualTo("1.2.0");
                });

        // User B tries to delete User A's Android token -> must NOT remove User A's token
        mockMvc.perform(delete("/api/v1/notifications/devices/" + androidToken)
                        .header("Authorization", "Bearer " + userB.accessToken()))
                .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByUserIdAndToken(userA.userId(), androidToken)).isPresent();

        // User A deletes own Android token -> removed
        mockMvc.perform(delete("/api/v1/notifications/devices/" + androidToken)
                        .header("Authorization", "Bearer " + userA.accessToken()))
                .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByUserIdAndToken(userA.userId(), androidToken)).isEmpty();
    }

    @Test
    @DisplayName("GET and PUT granular notification preferences including likesEnabled and followsEnabled")
    void shouldGetAndUpdateGranularPreferences() throws Exception {
        AuthResponse user = registerUser("granpref");

        mockMvc.perform(get("/api/v1/notifications/preferences")
                        .header("Authorization", "Bearer " + user.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likesEnabled").value(true))
                .andExpect(jsonPath("$.followsEnabled").value(true))
                .andExpect(jsonPath("$.rankingEnabled").value(true))
                .andExpect(jsonPath("$.streakEnabled").value(true));

        UpdateNotificationPreferencesRequest req = new UpdateNotificationPreferencesRequest(
                true, false, true, true, true, false, false, false
        );

        mockMvc.perform(put("/api/v1/notifications/preferences")
                        .header("Authorization", "Bearer " + user.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likesEnabled").value(false))
                .andExpect(jsonPath("$.followsEnabled").value(false))
                .andExpect(jsonPath("$.rankingEnabled").value(false))
                .andExpect(jsonPath("$.streakEnabled").value(false));
    }

    @Test
    @DisplayName("Creates NEW_FOLLOWER, FOLLOW_REQUEST, and FOLLOW_REQUEST_ACCEPTED notifications on real follow flows")
    void shouldCreateNotificationsForFollowFlows() throws Exception {
        AuthResponse follower = registerUser("follower");
        AuthResponse publicTarget = registerUser("pubtgt");
        AuthResponse privateTarget = registerUser("privtgt");

        // Follow public user -> NEW_FOLLOWER notification for publicTarget
        mockMvc.perform(post("/api/v1/follows/" + publicTarget.userId())
                        .header("Authorization", "Bearer " + follower.accessToken()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/notifications?unreadOnly=true")
                        .header("Authorization", "Bearer " + publicTarget.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].type").value("NEW_FOLLOWER"))
                .andExpect(jsonPath("$.content[0].referenceType").value("USER"))
                .andExpect(jsonPath("$.content[0].referenceId").value(follower.userId().toString()));

        // Make privateTarget private
        mockMvc.perform(patch("/api/v1/users/me/privacy")
                        .header("Authorization", "Bearer " + privateTarget.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePrivacyRequest(true))))
                .andExpect(status().isOk());

        // Follow private user -> FOLLOW_REQUEST notification for privateTarget
        mockMvc.perform(post("/api/v1/follows/" + privateTarget.userId())
                        .header("Authorization", "Bearer " + follower.accessToken()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/notifications?unreadOnly=true")
                        .header("Authorization", "Bearer " + privateTarget.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].type").value("FOLLOW_REQUEST"))
                .andExpect(jsonPath("$.content[0].referenceType").value("FOLLOW_REQUEST"));

        // Fetch pending request id and accept
        MvcResult pendingRes = mockMvc.perform(get("/api/v1/follows/requests/pending")
                        .header("Authorization", "Bearer " + privateTarget.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode pendingArray = objectMapper.readTree(pendingRes.getResponse().getContentAsString());
        UUID requestId = UUID.fromString(pendingArray.get(0).get("id").asText());

        mockMvc.perform(post("/api/v1/follows/requests/" + requestId + "/accept")
                        .header("Authorization", "Bearer " + privateTarget.accessToken()))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/notifications?unreadOnly=true")
                        .header("Authorization", "Bearer " + follower.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].type").value("FOLLOW_REQUEST_ACCEPTED"))
                .andExpect(jsonPath("$.content[0].referenceType").value("USER"))
                .andExpect(jsonPath("$.content[0].referenceId").value(privateTarget.userId().toString()));
    }
}

package com.studywithus.community;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.community.domain.CommunityRole;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.presentation.CommunityResponse;
import com.studywithus.community.presentation.CreateCommunityRequest;
import com.studywithus.community.presentation.UpdateCommunityBannerRequest;
import com.studywithus.community.presentation.UpdateCommunityCoverRequest;
import com.studywithus.community.presentation.UpdateCommunityRequest;
import com.studywithus.community.presentation.UpdateMemberRoleRequest;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.presentation.MediaAssetResponse;
import com.studywithus.media.presentation.RequestUploadUrlRequest;
import com.studywithus.media.presentation.UploadUrlResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CommunitySettingsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private static String ownerToken;
    private static String adminToken;
    private static UUID adminId;
    private static String memberToken;
    private static String outsiderToken;
    private static UUID communityId;

    private AuthResponse registerUser(String username, String email, String deviceId) throws Exception {
        RegisterRequest req = new RegisterRequest(
                username,
                username + " Name",
                email,
                "password123",
                LocalDate.of(2000, 3, 15),
                "USP",
                "Computacao",
                "Estudar",
                "Bio",
                deviceId
        );
        MvcResult result = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), AuthResponse.class);
    }

    private static byte[] createSamplePng(int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.BLUE);
        g.fillRect(0, 0, width, height);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return baos.toByteArray();
    }

    private MediaAssetResponse uploadAndConfirmImage(
            String token,
            MediaPurpose purpose,
            String filename,
            UUID targetId,
            int width,
            int height
    ) throws Exception {
        byte[] pngBytes = createSamplePng(width, height);
        MvcResult reqRes = mockMvc.perform(post("/api/v1/uploads")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RequestUploadUrlRequest(
                                purpose, filename, "image/png", pngBytes.length, targetId))))
                .andExpect(status().isCreated())
                .andReturn();
        UploadUrlResponse upload = objectMapper.readValue(reqRes.getResponse().getContentAsString(), UploadUrlResponse.class);

        URI uri = URI.create(upload.presignedUrl());
        mockMvc.perform(put(uri.getPath() + "?" + uri.getQuery())
                        .contentType("image/png")
                        .content(pngBytes))
                .andExpect(status().isOk());

        MvcResult confirmRes = mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(confirmRes.getResponse().getContentAsString(), MediaAssetResponse.class);
    }

    @Test
    @Order(1)
    @DisplayName("Setup: Register owner, admin, member, outsider and create public community")
    void setup_usersAndCommunity() throws Exception {
        AuthResponse ownerAuth = registerUser("owner_settings", "owner_settings@uni.edu", "dev-owner-set");
        AuthResponse adminAuth = registerUser("admin_settings", "admin_settings@uni.edu", "dev-admin-set");
        AuthResponse memberAuth = registerUser("member_settings", "member_settings@uni.edu", "dev-member-set");
        AuthResponse outsiderAuth = registerUser("outsider_settings", "outsider_settings@uni.edu", "dev-outsider-set");

        ownerToken = ownerAuth.accessToken();
        adminToken = adminAuth.accessToken();
        adminId = adminAuth.userId();
        memberToken = memberAuth.accessToken();
        outsiderToken = outsiderAuth.accessToken();

        CreateCommunityRequest createReq = new CreateCommunityRequest(
                "Settings Study Group",
                "Initial description",
                null,
                CommunityVisibility.PUBLIC,
                "UTC"
        );
        MvcResult commRes = mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isCreated())
                .andReturn();
        communityId = objectMapper.readValue(commRes.getResponse().getContentAsString(), CommunityResponse.class).id();
        assertThat(communityId).isNotNull();

        // Admin and Member join the public community; owner promotes Admin to ADMIN role
        mockMvc.perform(post("/api/v1/communities/" + communityId + "/members")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated());
        mockMvc.perform(put("/api/v1/communities/" + communityId + "/members/" + adminId + "/role")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateMemberRoleRequest(CommunityRole.ADMIN))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"));

        mockMvc.perform(post("/api/v1/communities/" + communityId + "/members")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isCreated());
    }

    @Test
    @Order(2)
    @DisplayName("ADMIN and MEMBER are rejected with 403 on uploads, cover, banner, and PATCH settings")
    void step2_adminAndMemberRejectedWith403() throws Exception {
        for (String nonOwnerToken : new String[]{adminToken, memberToken}) {
            mockMvc.perform(post("/api/v1/uploads")
                            .header("Authorization", "Bearer " + nonOwnerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new RequestUploadUrlRequest(
                                    MediaPurpose.COMMUNITY_COVER, "cover.png", "image/png", 128, communityId))))
                    .andExpect(status().isForbidden());

            mockMvc.perform(post("/api/v1/uploads")
                            .header("Authorization", "Bearer " + nonOwnerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new RequestUploadUrlRequest(
                                    MediaPurpose.COMMUNITY_BANNER, "banner.png", "image/png", 128, communityId))))
                    .andExpect(status().isForbidden());

            mockMvc.perform(post("/api/v1/communities/" + communityId + "/cover/upload")
                            .header("Authorization", "Bearer " + nonOwnerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new UpdateCommunityCoverRequest(UUID.randomUUID()))))
                    .andExpect(status().isForbidden());

            mockMvc.perform(post("/api/v1/communities/" + communityId + "/banner/upload")
                            .header("Authorization", "Bearer " + nonOwnerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new UpdateCommunityBannerRequest(UUID.randomUUID()))))
                    .andExpect(status().isForbidden());

            mockMvc.perform(patch("/api/v1/communities/" + communityId)
                            .header("Authorization", "Bearer " + nonOwnerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new UpdateCommunityRequest(
                                    "Hijacked Name", null, null, null, null, null, null))))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    @Order(3)
    @DisplayName("OWNER uploads community cover photo and GET community returns populated imageUrl")
    void step3_ownerUploadsCommunityCover() throws Exception {
        MediaAssetResponse confirmedCover = uploadAndConfirmImage(
                ownerToken, MediaPurpose.COMMUNITY_COVER, "cover.png", communityId, 300, 300);

        mockMvc.perform(post("/api/v1/communities/" + communityId + "/cover/upload")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateCommunityCoverRequest(confirmedCover.id()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value(containsString(confirmedCover.storageKey())))
                .andExpect(jsonPath("$.imageUrl").value(endsWith(".webp")));

        mockMvc.perform(get("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value(containsString(confirmedCover.storageKey())));
    }

    @Test
    @Order(4)
    @DisplayName("OWNER uploads community banner and GET community returns populated bannerUrl")
    void step4_ownerUploadsCommunityBanner() throws Exception {
        MediaAssetResponse confirmedBanner = uploadAndConfirmImage(
                ownerToken, MediaPurpose.COMMUNITY_BANNER, "banner.png", communityId, 800, 250);

        mockMvc.perform(post("/api/v1/communities/" + communityId + "/banner/upload")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateCommunityBannerRequest(confirmedBanner.id()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bannerUrl").value(containsString(confirmedBanner.storageKey())))
                .andExpect(jsonPath("$.bannerUrl").value(endsWith(".webp")));

        mockMvc.perform(get("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bannerUrl").value(containsString(confirmedBanner.storageKey())));
    }

    @Test
    @Order(5)
    @DisplayName("OWNER updates all community info via PATCH and switches PUBLIC -> PRIVATE")
    void step5_ownerUpdatesInfoAndSwitchesPublicToPrivate() throws Exception {
        UpdateCommunityRequest updateReq = new UpdateCommunityRequest(
                "Settings Study Group Updated",
                "Updated description for group",
                CommunityVisibility.PRIVATE,
                "America/Sao_Paulo",
                "MONTHLY",
                false,
                false
        );

        mockMvc.perform(patch("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Settings Study Group Updated"))
                .andExpect(jsonPath("$.description").value("Updated description for group"))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.timezone").value("America/Sao_Paulo"))
                .andExpect(jsonPath("$.rankingType").value("MONTHLY"))
                .andExpect(jsonPath("$.imageUrl").isNotEmpty())
                .andExpect(jsonPath("$.bannerUrl").isNotEmpty());

        // Switching PUBLIC -> PRIVATE hides community from public listing and blocks direct join
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + outsiderToken)
                        .param("visibility", "PUBLIC")
                        .param("search", "Settings Study Group Updated"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + outsiderToken)
                        .param("visibility", "PUBLIC")
                        .param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id", not(hasItem(communityId.toString()))));

        mockMvc.perform(post("/api/v1/communities/" + communityId + "/members")
                        .header("Authorization", "Bearer " + outsiderToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("COMMUNITY_PRIVATE_REQUIRES_JOIN_REQUEST"));
    }

    @Test
    @Order(6)
    @DisplayName("OWNER switches PRIVATE -> PUBLIC and removes image and banner via PATCH")
    void step6_ownerSwitchesPrivateToPublicAndRemovesMedia() throws Exception {
        UpdateCommunityRequest updateReq = new UpdateCommunityRequest(
                null,
                null,
                CommunityVisibility.PUBLIC,
                null,
                null,
                true,
                true
        );

        mockMvc.perform(patch("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("PUBLIC"))
                .andExpect(jsonPath("$.imageUrl").doesNotExist())
                .andExpect(jsonPath("$.bannerUrl").doesNotExist());

        // Switching PRIVATE -> PUBLIC restores community in public listing and allows direct join
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + outsiderToken)
                        .param("search", "Settings Study Group Updated"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(communityId.toString()))
                .andExpect(jsonPath("$.content[0].imageUrl").doesNotExist())
                .andExpect(jsonPath("$.content[0].bannerUrl").doesNotExist());

        mockMvc.perform(post("/api/v1/communities/" + communityId + "/members")
                        .header("Authorization", "Bearer " + outsiderToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.communityId").value(communityId.toString()))
                .andExpect(jsonPath("$.role").value("MEMBER"))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @Order(7)
    @DisplayName("Duplicate name on PATCH returns 409 CONFLICT")
    void step7_duplicateNameReturns409() throws Exception {
        CreateCommunityRequest otherReq = new CreateCommunityRequest(
                "Competing Study Group",
                "Another group",
                null,
                CommunityVisibility.PUBLIC,
                "UTC"
        );
        mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + outsiderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(otherReq)))
                .andExpect(status().isCreated());

        UpdateCommunityRequest duplicateUpdate = new UpdateCommunityRequest(
                "competing study group",
                null,
                null,
                null,
                null,
                null,
                null
        );
        mockMvc.perform(patch("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(duplicateUpdate)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("COMMUNITY_NAME_ALREADY_EXISTS"));
    }
}

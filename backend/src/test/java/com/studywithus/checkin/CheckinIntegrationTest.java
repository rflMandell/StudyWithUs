package com.studywithus.checkin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.checkin.presentation.CheckinResponse;
import com.studywithus.checkin.presentation.CreateCheckinRequest;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.presentation.CommunityResponse;
import com.studywithus.community.presentation.CreateCommunityRequest;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.presentation.MediaAssetResponse;
import com.studywithus.media.presentation.RequestUploadUrlRequest;
import com.studywithus.media.presentation.UploadUrlResponse;
import com.studywithus.social.presentation.CreateCommentRequest;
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
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CheckinIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private static String authorToken;
    private static UUID authorId;
    private static String nonMemberToken;
    private static UUID communityId;
    private static UUID createdCheckinId;
    private static String uploadedMediaKey;

    @Test
    @Order(1)
    @DisplayName("Setup: Register author and non-member users, author creates community")
    void setup() throws Exception {
        RegisterRequest authorReq = new RegisterRequest(
                "checkin_author",
                "Author Student",
                "author_checkin@uni.edu",
                "password123",
                LocalDate.of(2000, 3, 15),
                "USP",
                "Física",
                "Estudar",
                "Bio",
                "device-auth"
        );

        MvcResult resultAuthor = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(authorReq)))
                .andExpect(status().isCreated())
                .andReturn();
        AuthResponse auth = objectMapper.readValue(resultAuthor.getResponse().getContentAsString(), AuthResponse.class);
        authorToken = auth.accessToken();
        authorId = auth.userId();

        RegisterRequest nonMemberReq = new RegisterRequest(
                "non_member_user",
                "Non Member",
                "non_member@uni.edu",
                "password123",
                LocalDate.of(2002, 7, 22),
                "USP",
                "Física",
                "Observar",
                "Bio",
                "device-non"
        );

        MvcResult resultNonMember = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(nonMemberReq)))
                .andExpect(status().isCreated())
                .andReturn();
        AuthResponse nonAuth = objectMapper.readValue(resultNonMember.getResponse().getContentAsString(), AuthResponse.class);
        nonMemberToken = nonAuth.accessToken();

        CreateCommunityRequest commReq = new CreateCommunityRequest(
                "Grupo de Termodinâmica",
                "Resoluções e checkins diários",
                null,
                CommunityVisibility.PUBLIC,
                "America/Sao_Paulo"
        );

        MvcResult commResult = mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(commReq)))
                .andExpect(status().isCreated())
                .andReturn();

        CommunityResponse comm = objectMapper.readValue(commResult.getResponse().getContentAsString(), CommunityResponse.class);
        communityId = comm.id();
        assertThat(communityId).isNotNull();
    }

    @Test
    @Order(2)
    @DisplayName("Non-member attempting to create checkin receives 403 COMMUNITY_NOT_A_MEMBER")
    void step2_nonMemberCannotCreateCheckin() throws Exception {
        CreateCheckinRequest request = new CreateCheckinRequest(
                communityId,
                "Tentativa de check-in sem ser membro",
                List.of()
        );

        mockMvc.perform(post("/api/v1/checkins")
                        .header("Authorization", "Bearer " + nonMemberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("COMMUNITY_NOT_A_MEMBER"));
    }

    @Test
    @Order(3)
    @DisplayName("Author (active member) creates check-in with uploaded media and Idempotency-Key (201 Created)")
    void step3_authorCreatesCheckin() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB), "png", baos);
        byte[] pngBytes = baos.toByteArray();

        MvcResult uploadUrlRes = mockMvc.perform(post("/api/v1/uploads")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RequestUploadUrlRequest(
                                MediaPurpose.CHECKIN, "termo_ex1.png", "image/png", pngBytes.length, null))))
                .andExpect(status().isCreated())
                .andReturn();
        UploadUrlResponse uploadUrl = objectMapper.readValue(uploadUrlRes.getResponse().getContentAsString(), UploadUrlResponse.class);
        uploadedMediaKey = uploadUrl.storageKey();

        URI presignedUri = URI.create(uploadUrl.presignedUrl());
        mockMvc.perform(put(presignedUri.getPath() + "?" + presignedUri.getQuery())
                        .contentType("image/png")
                        .content(pngBytes))
                .andExpect(status().isOk());

        MvcResult confirmRes = mockMvc.perform(post("/api/v1/uploads/" + uploadUrl.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andReturn();
        MediaAssetResponse confirmedAsset = objectMapper.readValue(confirmRes.getResponse().getContentAsString(), MediaAssetResponse.class);
        uploadedMediaKey = confirmedAsset.storageKey();

        CreateCheckinRequest request = new CreateCheckinRequest(
                communityId,
                "Capítulo 4 - Entropia finalizado com 10 exercícios",
                List.of(uploadedMediaKey)
        );

        MvcResult result = mockMvc.perform(post("/api/v1/checkins")
                        .header("Authorization", "Bearer " + authorToken)
                        .header("Idempotency-Key", "idem-key-100")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.caption").value("Capítulo 4 - Entropia finalizado com 10 exercícios"))
                .andExpect(jsonPath("$.userId").value(authorId.toString()))
                .andExpect(jsonPath("$.mediaKeys[0]").value(uploadedMediaKey))
                .andReturn();

        CheckinResponse checkin = objectMapper.readValue(result.getResponse().getContentAsString(), CheckinResponse.class);
        createdCheckinId = checkin.id();
        assertThat(createdCheckinId).isNotNull();
    }

    @Test
    @Order(4)
    @DisplayName("Author sends identical request with same Idempotency-Key and gets same checkin")
    void step4_idempotentRequestReturnsSameCheckin() throws Exception {
        CreateCheckinRequest request = new CreateCheckinRequest(
                communityId,
                "Capítulo 4 - Entropia finalizado com 10 exercícios",
                List.of(uploadedMediaKey)
        );

        MvcResult result = mockMvc.perform(post("/api/v1/checkins")
                        .header("Authorization", "Bearer " + authorToken)
                        .header("Idempotency-Key", "idem-key-100")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(createdCheckinId.toString()))
                .andReturn();

        CheckinResponse checkin = objectMapper.readValue(result.getResponse().getContentAsString(), CheckinResponse.class);
        assertThat(checkin.id()).isEqualTo(createdCheckinId);
    }

    @Test
    @Order(5)
    @DisplayName("Get checkin details by ID returns 200 OK with enriched author, counts, and community mini-profile")
    void step5_getCheckinDetails() throws Exception {
        // Add a comment and a like on the checkin to verify accurate counts
        mockMvc.perform(post("/api/v1/checkins/" + createdCheckinId + "/comments")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCommentRequest("Primeiro comentário no check-in"))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/checkins/" + createdCheckinId + "/like")
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/checkins/" + createdCheckinId)
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(createdCheckinId.toString()))
                .andExpect(jsonPath("$.caption").value("Capítulo 4 - Entropia finalizado com 10 exercícios"))
                .andExpect(jsonPath("$.commentsCount").value(1))
                .andExpect(jsonPath("$.likesCount").value(1))
                .andExpect(jsonPath("$.likedByCurrentUser").value(true))
                .andExpect(jsonPath("$.authorName").value("Author Student"))
                .andExpect(jsonPath("$.authorUsername").value("checkin_author"))
                .andExpect(jsonPath("$.authorLevel").isNumber())
                .andExpect(jsonPath("$.authorTitle").isNotEmpty())
                .andExpect(jsonPath("$.authorAvatarBorder").isNotEmpty())
                .andExpect(jsonPath("$.communityName").value("Grupo de Termodinâmica"))
                .andExpect(jsonPath("$.communityDescription").value("Resoluções e checkins diários"))
                .andExpect(jsonPath("$.communityVisibility").value("PUBLIC"))
                .andExpect(jsonPath("$.communityMembersCount").value(1));
    }

    @Test
    @Order(6)
    @DisplayName("Standalone checkin details returns author info and null community mini-profile fields")
    void step5b_getStandaloneCheckinDetailsHasNullCommunityFields() throws Exception {
        CreateCheckinRequest standaloneReq = new CreateCheckinRequest(
                null,
                "Estudo solo sem comunidade",
                List.of()
        );
        MvcResult createRes = mockMvc.perform(post("/api/v1/checkins")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(standaloneReq)))
                .andExpect(status().isCreated())
                .andReturn();
        CheckinResponse standalone = objectMapper.readValue(createRes.getResponse().getContentAsString(), CheckinResponse.class);

        mockMvc.perform(get("/api/v1/checkins/" + standalone.id())
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(standalone.id().toString()))
                .andExpect(jsonPath("$.commentsCount").value(0))
                .andExpect(jsonPath("$.likesCount").value(0))
                .andExpect(jsonPath("$.likedByCurrentUser").value(false))
                .andExpect(jsonPath("$.authorName").value("Author Student"))
                .andExpect(jsonPath("$.authorUsername").value("checkin_author"))
                .andExpect(jsonPath("$.authorLevel").isNumber())
                .andExpect(jsonPath("$.communityId").doesNotExist())
                .andExpect(jsonPath("$.communityName").doesNotExist())
                .andExpect(jsonPath("$.communityDescription").doesNotExist())
                .andExpect(jsonPath("$.communityImageUrl").doesNotExist())
                .andExpect(jsonPath("$.communityVisibility").doesNotExist())
                .andExpect(jsonPath("$.communityMembersCount").doesNotExist());
    }

    @Test
    @Order(7)
    @DisplayName("List community checkins includes the newly created checkin with accurate commentsCount")
    void step6_listCommunityCheckins() throws Exception {
        mockMvc.perform(get("/api/v1/communities/" + communityId + "/checkins")
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content[0].id").value(createdCheckinId.toString()))
                .andExpect(jsonPath("$.content[0].commentsCount").value(1));
    }

    @Test
    @Order(8)
    @DisplayName("Non-author attempting to delete checkin receives 403 CHECKIN_ACCESS_DENIED")
    void step7_nonAuthorCannotDeleteCheckin() throws Exception {
        mockMvc.perform(delete("/api/v1/checkins/" + createdCheckinId)
                        .header("Authorization", "Bearer " + nonMemberToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CHECKIN_ACCESS_DENIED"));
    }

    @Test
    @Order(9)
    @DisplayName("Author deletes own checkin (204 No Content)")
    void step8_authorDeletesOwnCheckin() throws Exception {
        mockMvc.perform(delete("/api/v1/checkins/" + createdCheckinId)
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isNoContent());
    }

    @Test
    @Order(10)
    @DisplayName("Get checkin details after deletion returns 404 CHECKIN_NOT_FOUND")
    void step9_getDeletedCheckinReturns404() throws Exception {
        mockMvc.perform(get("/api/v1/checkins/" + createdCheckinId)
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CHECKIN_NOT_FOUND"));
    }
}

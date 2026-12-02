package com.studywithus.media;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import com.studywithus.identity.presentation.UpdateAvatarRequest;
import com.studywithus.identity.presentation.UpdateBannerRequest;
import com.studywithus.identity.presentation.UpdateUserProfileRequest;
import com.studywithus.media.domain.MediaAsset;
import com.studywithus.media.domain.MediaAssetRepository;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.domain.MediaStatus;
import com.studywithus.media.domain.ObjectStoragePort;
import com.studywithus.media.infrastructure.OrphanedMediaCleanupJob;
import com.studywithus.media.presentation.MediaAssetResponse;
import com.studywithus.media.presentation.RequestUploadUrlRequest;
import com.studywithus.media.presentation.UploadUrlResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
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
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MediaSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ObjectStoragePort objectStoragePort;

    @Autowired
    private MediaAssetRepository mediaAssetRepository;

    @Autowired
    private OrphanedMediaCleanupJob orphanedMediaCleanupJob;

    private String userToken;

    @BeforeEach
    void setUpUser() throws Exception {
        if (userToken != null) {
            return;
        }
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(
                                "sec_" + suffix, "Security Tester", "sec_" + suffix + "@uni.edu", "password123",
                                LocalDate.of(2000, 1, 1), "USP", "CC", "Estudar", "Bio", "sec-dev-" + suffix))))
                .andExpect(status().isCreated())
                .andReturn();
        AuthResponse auth = objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class);
        userToken = auth.accessToken();
    }

    private UploadUrlResponse requestAndPut(String filename, String contentType, MediaPurpose purpose, byte[] bytes) throws Exception {
        MvcResult reqRes = mockMvc.perform(post("/api/v1/uploads")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RequestUploadUrlRequest(
                                purpose, filename, contentType, bytes.length, null))))
                .andExpect(status().isCreated())
                .andReturn();
        UploadUrlResponse upload = objectMapper.readValue(reqRes.getResponse().getContentAsString(), UploadUrlResponse.class);

        URI uri = URI.create(upload.presignedUrl());
        mockMvc.perform(put(uri.getPath() + "?" + uri.getQuery())
                        .contentType(contentType)
                        .content(bytes))
                .andExpect(status().isOk());
        return upload;
    }

    private MediaAssetResponse uploadAndConfirmValidPng(MediaPurpose purpose, String filename) throws Exception {
        byte[] png = createImageBytes("png", 200, 200);
        UploadUrlResponse upload = requestAndPut(filename, "image/png", purpose, png);
        MvcResult confirmRes = mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(confirmRes.getResponse().getContentAsString(), MediaAssetResponse.class);
    }

    private static byte[] createImageBytes(String format, int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.BLUE);
        g.fillRect(0, 0, width, height);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, format, baos);
        return baos.toByteArray();
    }

    private static byte[] injectJpegComment(byte[] jpegBytes, String comment) {
        byte[] commentBytes = comment.getBytes(StandardCharsets.UTF_8);
        int segmentLength = commentBytes.length + 2;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        // Write JPEG SOI (FF D8)
        out.write(jpegBytes, 0, 2);
        // Write COM marker (FF FE) + 2-byte big-endian length + comment payload
        out.write(0xFF);
        out.write(0xFE);
        out.write((segmentLength >> 8) & 0xFF);
        out.write(segmentLength & 0xFF);
        out.write(commentBytes, 0, commentBytes.length);
        // Write remainder of JPEG
        out.write(jpegBytes, 2, jpegBytes.length - 2);
        return out.toByteArray();
    }

    @Test
    @DisplayName("Rejects XSS script and PE executable disguised as .jpg and cleans up storage")
    void rejectsScriptAndExecutableDisguisedAsJpg() throws Exception {
        byte[] xssPayload = "<script>alert('xss')</script>".getBytes(StandardCharsets.UTF_8);
        UploadUrlResponse xssUpload = requestAndPut("exploit.jpg", "image/jpeg", MediaPurpose.AVATAR, xssPayload);

        mockMvc.perform(post("/api/v1/uploads/" + xssUpload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_MEDIA_MIME_TYPE"));
        assertThat(objectStoragePort.exists(xssUpload.storageKey())).isFalse();

        byte[] exePayload = new byte[]{'M', 'Z', (byte) 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x50, 0x45};
        UploadUrlResponse exeUpload = requestAndPut("malware.jpg", "image/jpeg", MediaPurpose.AVATAR, exePayload);

        mockMvc.perform(post("/api/v1/uploads/" + exeUpload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_MEDIA_MIME_TYPE"));
        assertThat(objectStoragePort.exists(exeUpload.storageKey())).isFalse();
    }

    @Test
    @DisplayName("Rejects extension spoofing (PNG bytes uploaded as .jpg) and cleans up storage")
    void rejectsExtensionSpoofing() throws Exception {
        byte[] pngBytes = createImageBytes("png", 64, 64);
        UploadUrlResponse upload = requestAndPut("spoofed.jpg", "image/jpeg", MediaPurpose.AVATAR, pngBytes);

        mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MEDIA_EXTENSION_MISMATCH"));

        assertThat(objectStoragePort.exists(upload.storageKey())).isFalse();
    }

    @Test
    @DisplayName("Rejects corrupt/polyglot JPEG (valid FF D8 FF magic bytes + arbitrary text) with CORRUPT_IMAGE and cleans up")
    void rejectsCorruptPolyglotJpeg() throws Exception {
        byte[] polyglot = new byte[]{
                (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0,
                'P', 'O', 'L', 'Y', 'G', 'L', 'O', 'T', '_', 'P', 'A', 'Y', 'L', 'O', 'A', 'D'
        };
        UploadUrlResponse upload = requestAndPut("polyglot.jpg", "image/jpeg", MediaPurpose.AVATAR, polyglot);

        mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("CORRUPT_IMAGE"));

        assertThat(objectStoragePort.exists(upload.storageKey())).isFalse();
    }

    @Test
    @DisplayName("Strips embedded EXIF/comment metadata from valid JPEG during confirmation")
    void stripsEmbeddedMetadataFromJpeg() throws Exception {
        String secretMetadata = "GPS:37.7749,-122.4194;SecretExifPayload";
        byte[] jpegWithComment = injectJpegComment(createImageBytes("jpeg", 120, 120), secretMetadata);
        assertThat(new String(jpegWithComment, StandardCharsets.ISO_8859_1)).contains(secretMetadata);

        UploadUrlResponse upload = requestAndPut("photo.jpg", "image/jpeg", MediaPurpose.AVATAR, jpegWithComment);

        MvcResult confirmRes = mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detectedMimeType").value("image/webp"))
                .andReturn();

        MediaAssetResponse confirmed = objectMapper.readValue(confirmRes.getResponse().getContentAsString(), MediaAssetResponse.class);
        URI publicUri = URI.create(confirmed.url());
        MvcResult served = mockMvc.perform(get(publicUri.getPath()))
                .andExpect(status().isOk())
                .andReturn();

        byte[] servedBytes = served.getResponse().getContentAsByteArray();
        assertThat(new String(servedBytes, StandardCharsets.ISO_8859_1)).doesNotContain(secretMetadata);
    }

    @Test
    @DisplayName("Documents current WebP gap: RIFF....WEBP header + invalid body is accepted without decoding")
    void fakeWebpBypassBehavior() throws Exception {
        // RIFF....WEBP magic bytes followed by non-WebP arbitrary payload
        byte[] fakeWebp = "RIFF\u0024\u0000\u0000\u0000WEBPPAYLOAD_NOT_A_REAL_WEBP".getBytes(StandardCharsets.ISO_8859_1);
        UploadUrlResponse upload = requestAndPut("fake.webp", "image/webp", MediaPurpose.AVATAR, fakeWebp);

        // Because ImageIO.read returns null for WebP and ImageIOProcessorAdapter falls back to rawBytes
        // when mimeType is image/webp, confirm currently succeeds with width=0, height=0!
        MvcResult confirmRes = mockMvc.perform(post("/api/v1/uploads/" + upload.mediaId() + "/confirm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detectedMimeType").value("image/webp"))
                .andExpect(jsonPath("$.width").value(0))
                .andExpect(jsonPath("$.height").value(0))
                .andReturn();

        MediaAssetResponse confirmed = objectMapper.readValue(confirmRes.getResponse().getContentAsString(), MediaAssetResponse.class);
        assertThat(objectStoragePort.download(confirmed.storageKey())).isEqualTo(fakeWebp);
    }

    @Test
    @DisplayName("Replacing/removing avatar and banner marks previous MediaAsset ORPHANED and cleanup job deletes expired ones")
    void orphanedMediaMarkingAndCleanupFlow() throws Exception {
        // 1. Set avatar 1, then replace with avatar 2 -> avatar 1 becomes ORPHANED
        MediaAssetResponse avatar1 = uploadAndConfirmValidPng(MediaPurpose.AVATAR, "avatar1.png");
        mockMvc.perform(post("/api/v1/users/me/avatar/upload")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateAvatarRequest(avatar1.id()))))
                .andExpect(status().isOk());

        MediaAssetResponse avatar2 = uploadAndConfirmValidPng(MediaPurpose.AVATAR, "avatar2.png");
        mockMvc.perform(post("/api/v1/users/me/avatar/upload")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateAvatarRequest(avatar2.id()))))
                .andExpect(status().isOk());

        MediaAsset orphanedAvatar1 = mediaAssetRepository.findById(avatar1.id()).orElseThrow();
        assertThat(orphanedAvatar1.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        assertThat(orphanedAvatar1.getOrphanedAt()).isNotNull();

        MediaAsset activeAvatar2 = mediaAssetRepository.findById(avatar2.id()).orElseThrow();
        assertThat(activeAvatar2.getStatus()).isEqualTo(MediaStatus.PROCESSED);

        // 2. Set banner, then remove banner -> banner becomes ORPHANED
        MediaAssetResponse banner = uploadAndConfirmValidPng(MediaPurpose.USER_BANNER, "banner.png");
        mockMvc.perform(post("/api/v1/users/me/banner/upload")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateBannerRequest(banner.id()))))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/users/me")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateUserProfileRequest(
                                null, null, null, null, null, null, true))))
                .andExpect(status().isOk());

        MediaAsset orphanedBanner = mediaAssetRepository.findById(banner.id()).orElseThrow();
        assertThat(orphanedBanner.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        assertThat(orphanedBanner.getOrphanedAt()).isNotNull();

        // 3. Backdate avatar1's orphanedAt to >24h ago; keep banner recent (<24h)
        orphanedAvatar1.setOrphanedAt(Instant.now().minus(25, ChronoUnit.HOURS));
        mediaAssetRepository.save(orphanedAvatar1);

        int cleaned = orphanedMediaCleanupJob.cleanupOrphanedMedia();
        assertThat(cleaned).isGreaterThanOrEqualTo(1);

        // Expired avatar1 is DELETED and its objects are removed from ObjectStoragePort
        MediaAsset deletedAvatar1 = mediaAssetRepository.findById(avatar1.id()).orElseThrow();
        assertThat(deletedAvatar1.getStatus()).isEqualTo(MediaStatus.DELETED);
        assertThat(deletedAvatar1.getDeletedAt()).isNotNull();
        assertThat(objectStoragePort.exists(avatar1.storageKey())).isFalse();
        assertThat(objectStoragePort.exists(avatar1.thumbnailKey())).isFalse();

        // Recent orphaned banner is untouched
        MediaAsset stillOrphanedBanner = mediaAssetRepository.findById(banner.id()).orElseThrow();
        assertThat(stillOrphanedBanner.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        assertThat(objectStoragePort.exists(banner.storageKey())).isTrue();
    }
}

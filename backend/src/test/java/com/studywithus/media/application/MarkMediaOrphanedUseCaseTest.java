package com.studywithus.media.application;

import com.studywithus.media.domain.MediaAsset;
import com.studywithus.media.domain.MediaAssetRepository;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.domain.MediaStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MarkMediaOrphanedUseCaseTest {

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    @InjectMocks
    private MarkMediaOrphanedUseCase useCase;

    @Test
    @DisplayName("Does nothing for null, blank, or external URLs")
    void ignoresNullBlankAndExternalUrls() {
        useCase.markOrphanedByUrl(null);
        useCase.markOrphanedByUrl("   ");
        useCase.markOrphanedByUrl("https://lh3.googleusercontent.com/a/external-avatar");

        verifyNoInteractions(mediaAssetRepository);
    }

    @Test
    @DisplayName("Extracts storageKey from local public URL and marks asset ORPHANED")
    void marksOrphanedFromLocalUrl() {
        UUID ownerId = UUID.randomUUID();
        String storageKey = "uploads/avatar/" + ownerId + "/photo.webp";
        MediaAsset asset = MediaAsset.builder()
                .id(UUID.randomUUID())
                .ownerId(ownerId)
                .purpose(MediaPurpose.AVATAR)
                .status(MediaStatus.PROCESSED)
                .storageKey(storageKey)
                .createdAt(Instant.now())
                .build();

        when(mediaAssetRepository.findByStorageKey(storageKey)).thenReturn(Optional.of(asset));

        useCase.markOrphanedByUrl("http://localhost:8080/api/v1/media/public/" + storageKey, ownerId);

        assertThat(asset.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        assertThat(asset.getOrphanedAt()).isNotNull();
        verify(mediaAssetRepository).save(asset);
    }

    @Test
    @DisplayName("Extracts storageKey from S3 URL with query string and marks asset ORPHANED")
    void marksOrphanedFromS3Url() {
        UUID ownerId = UUID.randomUUID();
        String storageKey = "uploads/community_banner/" + ownerId + "/banner.webp";
        MediaAsset asset = MediaAsset.builder()
                .id(UUID.randomUUID())
                .ownerId(ownerId)
                .purpose(MediaPurpose.COMMUNITY_BANNER)
                .status(MediaStatus.PROCESSED)
                .storageKey(storageKey)
                .createdAt(Instant.now())
                .build();

        when(mediaAssetRepository.findByStorageKey(storageKey)).thenReturn(Optional.of(asset));

        useCase.markOrphanedByUrl("https://s3.example.com/studywithus-media/" + storageKey + "?v=1");

        assertThat(asset.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        assertThat(asset.getOrphanedAt()).isNotNull();
        verify(mediaAssetRepository).save(asset);
    }

    @Test
    @DisplayName("Skips assets already DELETED or ORPHANED")
    void skipsAlreadyDeletedOrOrphaned() {
        String storageKey = "uploads/avatar/u1/old.webp";
        MediaAsset deleted = MediaAsset.builder()
                .id(UUID.randomUUID())
                .status(MediaStatus.DELETED)
                .storageKey(storageKey)
                .build();
        when(mediaAssetRepository.findByStorageKey(storageKey)).thenReturn(Optional.of(deleted));

        useCase.markOrphanedByUrl("http://localhost:8080/api/v1/media/public/" + storageKey);

        verify(mediaAssetRepository, never()).save(any());
    }

    @Test
    @DisplayName("Skips if ownerId is specified and does not match asset owner")
    void skipsWhenOwnerMismatch() {
        UUID realOwner = UUID.randomUUID();
        UUID otherOwner = UUID.randomUUID();
        String storageKey = "uploads/avatar/" + realOwner + "/a.webp";
        MediaAsset asset = MediaAsset.builder()
                .id(UUID.randomUUID())
                .ownerId(realOwner)
                .status(MediaStatus.PROCESSED)
                .storageKey(storageKey)
                .build();
        when(mediaAssetRepository.findByStorageKey(storageKey)).thenReturn(Optional.of(asset));

        useCase.markOrphanedByUrl("http://localhost:8080/api/v1/media/public/" + storageKey, otherOwner);

        assertThat(asset.getStatus()).isEqualTo(MediaStatus.PROCESSED);
        verify(mediaAssetRepository, never()).save(any());
    }
}

package com.studywithus.media.infrastructure;

import com.studywithus.media.domain.MediaAsset;
import com.studywithus.media.domain.MediaAssetRepository;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.domain.MediaStatus;
import com.studywithus.media.domain.ObjectStoragePort;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrphanedMediaCleanupJobTest {

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    @Mock
    private ObjectStoragePort objectStoragePort;

    @InjectMocks
    private OrphanedMediaCleanupJob cleanupJob;

    @Test
    @DisplayName("Deletes storage objects and marks expired orphaned assets as DELETED")
    void cleansUpExpiredOrphanedAssets() {
        MediaAsset expiredWithThumb = MediaAsset.builder()
                .id(UUID.randomUUID())
                .ownerId(UUID.randomUUID())
                .purpose(MediaPurpose.AVATAR)
                .status(MediaStatus.ORPHANED)
                .storageKey("uploads/avatar/u1/old.webp")
                .thumbnailKey("thumbnails/avatar/u1/old.webp")
                .orphanedAt(Instant.now().minus(25, ChronoUnit.HOURS))
                .build();

        MediaAsset expiredWithoutThumb = MediaAsset.builder()
                .id(UUID.randomUUID())
                .ownerId(UUID.randomUUID())
                .purpose(MediaPurpose.USER_BANNER)
                .status(MediaStatus.ORPHANED)
                .storageKey("uploads/user_banner/u1/old-banner.webp")
                .thumbnailKey(null)
                .orphanedAt(Instant.now().minus(30, ChronoUnit.HOURS))
                .build();

        when(mediaAssetRepository.findOrphanedBefore(any(Instant.class)))
                .thenReturn(List.of(expiredWithThumb, expiredWithoutThumb));

        int cleaned = cleanupJob.cleanupOrphanedMedia();

        assertThat(cleaned).isEqualTo(2);
        verify(objectStoragePort).delete("uploads/avatar/u1/old.webp");
        verify(objectStoragePort).delete("thumbnails/avatar/u1/old.webp");
        verify(objectStoragePort).delete("uploads/user_banner/u1/old-banner.webp");
        assertThat(expiredWithThumb.getStatus()).isEqualTo(MediaStatus.DELETED);
        assertThat(expiredWithThumb.getDeletedAt()).isNotNull();
        assertThat(expiredWithoutThumb.getStatus()).isEqualTo(MediaStatus.DELETED);
        assertThat(expiredWithoutThumb.getDeletedAt()).isNotNull();
        verify(mediaAssetRepository).save(expiredWithThumb);
        verify(mediaAssetRepository).save(expiredWithoutThumb);
    }

    @Test
    @DisplayName("Continues batch when deleting one orphaned asset fails")
    void continuesBatchOnSingleDeletionFailure() {
        MediaAsset failing = MediaAsset.builder()
                .id(UUID.randomUUID())
                .status(MediaStatus.ORPHANED)
                .storageKey("uploads/avatar/u1/fail.webp")
                .orphanedAt(Instant.now().minus(48, ChronoUnit.HOURS))
                .build();

        MediaAsset succeeding = MediaAsset.builder()
                .id(UUID.randomUUID())
                .status(MediaStatus.ORPHANED)
                .storageKey("uploads/avatar/u1/ok.webp")
                .orphanedAt(Instant.now().minus(48, ChronoUnit.HOURS))
                .build();

        when(mediaAssetRepository.findOrphanedBefore(any(Instant.class)))
                .thenReturn(List.of(failing, succeeding));
        doThrow(new RuntimeException("S3 timeout")).when(objectStoragePort).delete("uploads/avatar/u1/fail.webp");

        int cleaned = cleanupJob.cleanupOrphanedMedia();

        assertThat(cleaned).isEqualTo(1);
        assertThat(failing.getStatus()).isEqualTo(MediaStatus.ORPHANED);
        verify(mediaAssetRepository, never()).save(failing);
        assertThat(succeeding.getStatus()).isEqualTo(MediaStatus.DELETED);
        verify(mediaAssetRepository).save(succeeding);
    }
}

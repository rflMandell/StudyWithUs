package com.studywithus.media.infrastructure;

import com.studywithus.media.domain.MediaAsset;
import com.studywithus.media.domain.MediaAssetRepository;
import com.studywithus.media.domain.ObjectStoragePort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Scheduled job that deletes expired {@code ORPHANED} media objects from object storage
 * and marks their database records as {@code DELETED}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrphanedMediaCleanupJob {

    private final MediaAssetRepository mediaAssetRepository;
    private final ObjectStoragePort objectStoragePort;

    @Value("${app.media.orphan-retention-hours:24}")
    private long retentionHours = 24L;

    @Scheduled(cron = "${app.media.orphan-cleanup-cron:0 0 4 * * *}")
    public int cleanupOrphanedMedia() {
        Instant cutoff = Instant.now().minus(Duration.ofHours(retentionHours));
        List<MediaAsset> expired = mediaAssetRepository.findOrphanedBefore(cutoff);
        if (expired.isEmpty()) {
            return 0;
        }

        int cleaned = 0;
        for (MediaAsset asset : expired) {
            try {
                if (asset.getStorageKey() != null) {
                    objectStoragePort.delete(asset.getStorageKey());
                }
                if (asset.getThumbnailKey() != null) {
                    objectStoragePort.delete(asset.getThumbnailKey());
                }
                asset.markDeleted();
                mediaAssetRepository.save(asset);
                cleaned++;
            } catch (Exception ex) {
                log.warn("Failed to cleanup orphaned media asset id={} storageKey={}: {}",
                        asset.getId(), asset.getStorageKey(), ex.getMessage());
            }
        }

        if (cleaned > 0) {
            log.info("OrphanedMediaCleanupJob cleaned up {}/{} orphaned media assets (cutoff={})",
                    cleaned, expired.size(), cutoff);
        }
        return cleaned;
    }
}

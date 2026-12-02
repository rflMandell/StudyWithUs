package com.studywithus.media.application;

import com.studywithus.media.domain.MediaAsset;
import com.studywithus.media.domain.MediaAssetRepository;
import com.studywithus.media.domain.MediaStatus;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

/**
 * Marks a previously referenced {@link MediaAsset} as {@link MediaStatus#ORPHANED}
 * when it is replaced or removed, so it can be cleaned up asynchronously.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MarkMediaOrphanedUseCase {

    private static final String UPLOADS_SEGMENT = "/uploads/";
    private static final String PUBLIC_MEDIA_SEGMENT = "/api/v1/media/public/";

    private final MediaAssetRepository mediaAssetRepository;

    @Transactional
    public void markOrphanedByUrl(String mediaUrl) {
        markOrphanedByUrl(mediaUrl, null);
    }

    @Transactional
    public void markOrphanedByUrl(String mediaUrl, UUID ownerId) {
        if (mediaUrl == null || mediaUrl.isBlank()) {
            return;
        }
        try {
            Optional<String> storageKeyOpt = extractStorageKey(mediaUrl);
            if (storageKeyOpt.isEmpty()) {
                return;
            }
            Optional<MediaAsset> assetOpt = mediaAssetRepository.findByStorageKey(storageKeyOpt.get());
            if (assetOpt.isEmpty()) {
                return;
            }
            MediaAsset asset = assetOpt.get();
            if (ownerId != null && !asset.isOwnedBy(ownerId)) {
                log.debug("Skipping orphan marking for mediaId={} because ownerId={} does not match", asset.getId(), ownerId);
                return;
            }
            if (asset.getStatus() == MediaStatus.DELETED || asset.getStatus() == MediaStatus.ORPHANED) {
                return;
            }
            asset.markOrphaned();
            mediaAssetRepository.save(asset);
            log.debug("Marked media asset as ORPHANED: mediaId={}, storageKey={}", asset.getId(), asset.getStorageKey());
        } catch (Exception ex) {
            log.warn("Failed to mark media asset as ORPHANED for url={}: {}", mediaUrl, ex.getMessage());
        }
    }

    static Optional<String> extractStorageKey(String mediaUrl) {
        String cleaned = mediaUrl.trim();
        int queryIdx = cleaned.indexOf('?');
        if (queryIdx >= 0) {
            cleaned = cleaned.substring(0, queryIdx);
        }
        int fragmentIdx = cleaned.indexOf('#');
        if (fragmentIdx >= 0) {
            cleaned = cleaned.substring(0, fragmentIdx);
        }
        if (cleaned.isBlank()) {
            return Optional.empty();
        }
        int uploadsIdx = cleaned.indexOf(UPLOADS_SEGMENT);
        if (uploadsIdx >= 0) {
            String key = cleaned.substring(uploadsIdx + 1);
            return key.isBlank() ? Optional.empty() : Optional.of(key);
        }
        if (cleaned.startsWith("uploads/")) {
            return Optional.of(cleaned);
        }
        int publicIdx = cleaned.indexOf(PUBLIC_MEDIA_SEGMENT);
        if (publicIdx >= 0) {
            String key = cleaned.substring(publicIdx + PUBLIC_MEDIA_SEGMENT.length());
            return key.isBlank() ? Optional.empty() : Optional.of(key);
        }
        return Optional.empty();
    }
}

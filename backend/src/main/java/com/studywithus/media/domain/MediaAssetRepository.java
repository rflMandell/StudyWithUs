package com.studywithus.media.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MediaAssetRepository {
    MediaAsset save(MediaAsset mediaAsset);
    Optional<MediaAsset> findById(UUID id);
    Optional<MediaAsset> findByStorageKey(String storageKey);
    List<MediaAsset> findOrphanedBefore(Instant cutoff);
}

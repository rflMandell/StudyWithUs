package com.studywithus.media.infrastructure;

import com.studywithus.media.domain.MediaStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SpringDataMediaAssetRepository extends JpaRepository<MediaAssetJpaEntity, UUID> {
    Optional<MediaAssetJpaEntity> findByStorageKey(String storageKey);
    List<MediaAssetJpaEntity> findByStatusAndOrphanedAtBefore(MediaStatus status, Instant cutoff);
}

package com.studywithus.identity.infrastructure;

import com.studywithus.identity.domain.OAuthProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SpringDataOAuthAccountRepository extends JpaRepository<OAuthAccountJpaEntity, UUID> {
    Optional<OAuthAccountJpaEntity> findByProviderAndProviderUserId(OAuthProvider provider, String providerUserId);
    List<OAuthAccountJpaEntity> findByUserId(UUID userId);
}

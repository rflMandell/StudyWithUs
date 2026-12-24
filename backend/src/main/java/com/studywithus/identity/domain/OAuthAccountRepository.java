package com.studywithus.identity.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OAuthAccountRepository {
    OAuthAccount save(OAuthAccount account);
    Optional<OAuthAccount> findByProviderAndProviderUserId(OAuthProvider provider, String providerUserId);
    List<OAuthAccount> findByUserId(UUID userId);
}

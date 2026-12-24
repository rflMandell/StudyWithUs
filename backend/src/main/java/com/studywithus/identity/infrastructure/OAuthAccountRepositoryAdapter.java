package com.studywithus.identity.infrastructure;

import com.studywithus.identity.domain.OAuthAccount;
import com.studywithus.identity.domain.OAuthAccountRepository;
import com.studywithus.identity.domain.OAuthProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class OAuthAccountRepositoryAdapter implements OAuthAccountRepository {

    private final SpringDataOAuthAccountRepository springDataOAuthAccountRepository;

    @Override
    public OAuthAccount save(OAuthAccount account) {
        OAuthAccountJpaEntity entity = OAuthAccountJpaEntity.fromDomain(account);
        return springDataOAuthAccountRepository.save(entity).toDomain();
    }

    @Override
    public Optional<OAuthAccount> findByProviderAndProviderUserId(OAuthProvider provider, String providerUserId) {
        return springDataOAuthAccountRepository
                .findByProviderAndProviderUserId(provider, providerUserId)
                .map(OAuthAccountJpaEntity::toDomain);
    }

    @Override
    public List<OAuthAccount> findByUserId(UUID userId) {
        return springDataOAuthAccountRepository.findByUserId(userId).stream()
                .map(OAuthAccountJpaEntity::toDomain)
                .toList();
    }
}

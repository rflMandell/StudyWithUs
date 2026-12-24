package com.studywithus.identity.infrastructure;

import com.studywithus.identity.domain.OAuthAccount;
import com.studywithus.identity.domain.OAuthProvider;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "oauth_accounts",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_oauth_provider_user",
                columnNames = {"provider", "provider_user_id"}
        )
)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OAuthAccountJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false, length = 50)
    private OAuthProvider provider;

    @Column(name = "provider_user_id", nullable = false, length = 255)
    private String providerUserId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public OAuthAccount toDomain() {
        return OAuthAccount.builder()
                .id(id)
                .userId(userId)
                .provider(provider)
                .providerUserId(providerUserId)
                .createdAt(createdAt)
                .build();
    }

    public static OAuthAccountJpaEntity fromDomain(OAuthAccount account) {
        return OAuthAccountJpaEntity.builder()
                .id(account.getId())
                .userId(account.getUserId())
                .provider(account.getProvider())
                .providerUserId(account.getProviderUserId())
                .createdAt(account.getCreatedAt() != null ? account.getCreatedAt() : Instant.now())
                .build();
    }
}

package com.studywithus.identity.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OAuthAccount {
    private UUID id;
    private UUID userId;
    private OAuthProvider provider;
    private String providerUserId;
    private Instant createdAt;

    public static OAuthAccount create(UUID userId, OAuthProvider provider, String providerUserId) {
        return OAuthAccount.builder()
                .userId(userId)
                .provider(provider)
                .providerUserId(providerUserId)
                .createdAt(Instant.now())
                .build();
    }
}

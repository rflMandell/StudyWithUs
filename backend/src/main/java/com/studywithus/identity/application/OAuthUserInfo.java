package com.studywithus.identity.application;

import com.studywithus.identity.domain.OAuthProvider;

public record OAuthUserInfo(
        OAuthProvider provider,
        String providerUserId,
        String email,
        boolean emailVerified,
        String name,
        String avatarUrl
) {
}

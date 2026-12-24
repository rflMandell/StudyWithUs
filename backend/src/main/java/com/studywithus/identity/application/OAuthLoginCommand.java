package com.studywithus.identity.application;

import com.studywithus.identity.domain.OAuthProvider;

public record OAuthLoginCommand(
        OAuthProvider provider,
        String idToken,
        String name,
        String deviceId
) {
}

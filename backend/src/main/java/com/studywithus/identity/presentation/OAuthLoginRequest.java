package com.studywithus.identity.presentation;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.studywithus.identity.application.OAuthLoginCommand;
import com.studywithus.identity.domain.OAuthProvider;
import jakarta.validation.constraints.NotBlank;

public record OAuthLoginRequest(
        @NotBlank(message = "ID token is required")
        @JsonAlias("id_token")
        String idToken,

        String name,

        String deviceId
) {
    public OAuthLoginCommand toCommand(OAuthProvider provider) {
        return new OAuthLoginCommand(provider, idToken, name, deviceId);
    }
}

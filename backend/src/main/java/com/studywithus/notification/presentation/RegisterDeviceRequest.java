package com.studywithus.notification.presentation;

import com.studywithus.notification.application.RegisterDeviceTokenCommand;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record RegisterDeviceRequest(
        @NotBlank(message = "O token do dispositivo é obrigatório")
        String token,

        String platform,

        @Size(max = 50, message = "A versão do aplicativo deve ter no máximo 50 caracteres")
        String appVersion
) {
    public RegisterDeviceRequest(String token, String platform) {
        this(token, platform, null);
    }

    public RegisterDeviceTokenCommand toCommand(UUID userId) {
        return new RegisterDeviceTokenCommand(userId, token, platform, appVersion);
    }
}

package com.studywithus.notification.domain;

import com.studywithus.shared.domain.DomainException;
import org.springframework.http.HttpStatus;

import java.util.Locale;

public enum DevicePlatform {
    IOS,
    ANDROID,
    WEB;

    public static DevicePlatform fromString(String value) {
        if (value == null || value.isBlank()) {
            throw invalidPlatform();
        }
        try {
            return DevicePlatform.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw invalidPlatform();
        }
    }

    private static DomainException invalidPlatform() {
        return new DomainException(
                HttpStatus.BAD_REQUEST,
                "INVALID_PLATFORM",
                "Plataforma inválida. Valores suportados: IOS, ANDROID, WEB"
        );
    }
}

package com.studywithus.notification.application;

import com.studywithus.notification.domain.DevicePlatform;
import com.studywithus.notification.domain.DeviceToken;
import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class RegisterDeviceTokenUseCase implements UseCase<RegisterDeviceTokenCommand, Void> {

    private final DeviceTokenRepository repository;

    @Override
    @Transactional
    public Void execute(RegisterDeviceTokenCommand command) {
        if (command.token() == null || command.token().isBlank()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "O token do dispositivo é obrigatório");
        }

        String cleanToken = command.token().trim();
        String normalizedPlatform = DevicePlatform.fromString(command.platform()).name();
        String cleanAppVersion = (command.appVersion() != null && !command.appVersion().isBlank())
                ? command.appVersion().trim()
                : null;

        List<DeviceToken> sameTokens = repository.findAllByToken(cleanToken);
        for (DeviceToken other : sameTokens) {
            if (!other.getUserId().equals(command.userId()) && other.isActive()) {
                other.deactivate();
                repository.save(other);
            }
        }

        Optional<DeviceToken> existingOpt = repository.findByUserIdAndToken(command.userId(), cleanToken);
        if (existingOpt.isPresent()) {
            DeviceToken existing = existingOpt.get();
            existing.updateRegistration(normalizedPlatform, cleanAppVersion);
            repository.save(existing);
        } else {
            DeviceToken newToken = DeviceToken.create(command.userId(), cleanToken, normalizedPlatform, cleanAppVersion);
            repository.save(newToken);
        }

        return null;
    }
}

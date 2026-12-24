package com.studywithus.notification.application;

import com.studywithus.notification.domain.DeviceTokenRepository;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UnregisterDeviceTokenUseCase implements UseCase<UnregisterDeviceTokenCommand, Void> {

    private final DeviceTokenRepository repository;

    @Override
    @Transactional
    public Void execute(UnregisterDeviceTokenCommand command) {
        if (command.token() == null || command.token().isBlank()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "O token do dispositivo é obrigatório");
        }

        repository.deleteByUserIdAndToken(command.userId(), command.token().trim());
        return null;
    }
}

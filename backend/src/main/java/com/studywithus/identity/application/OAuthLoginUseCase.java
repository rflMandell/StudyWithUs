package com.studywithus.identity.application;

import com.studywithus.identity.domain.GlobalRole;
import com.studywithus.identity.domain.OAuthAccount;
import com.studywithus.identity.domain.OAuthAccountRepository;
import com.studywithus.identity.domain.RefreshToken;
import com.studywithus.identity.domain.RefreshTokenRepository;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.identity.domain.UserStatus;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class OAuthLoginUseCase implements UseCase<OAuthLoginCommand, AuthResult> {

    private static final int MIN_USERNAME_LENGTH = 3;
    private static final int MAX_USERNAME_LENGTH = 30;
    private static final int MAX_NAME_LENGTH = 100;

    private final OAuthTokenVerifierPort oauthTokenVerifierPort;
    private final OAuthAccountRepository oauthAccountRepository;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final TokenServicePort tokenService;

    @Override
    @Transactional
    public AuthResult execute(OAuthLoginCommand command) {
        if (command == null || command.provider() == null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_OAUTH_PROVIDER", "OAuth provider is required");
        }
        if (command.idToken() == null || command.idToken().isBlank()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_OAUTH_TOKEN", "OAuth ID token is required");
        }

        OAuthUserInfo info = oauthTokenVerifierPort.verify(command.provider(), command.idToken().trim());
        Instant now = Instant.now();

        User user;
        Optional<OAuthAccount> existingAccount = oauthAccountRepository
                .findByProviderAndProviderUserId(command.provider(), info.providerUserId());

        if (existingAccount.isPresent()) {
            User linkedUser = userRepository.findById(existingAccount.get().getUserId())
                    .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));
            user = validateStatusAndReactivateIfNeeded(linkedUser, now);
        } else {
            if (info.email() == null || info.email().isBlank()) {
                throw new DomainException(HttpStatus.BAD_REQUEST, "OAUTH_EMAIL_REQUIRED", "Email claim is required from OAuth provider");
            }
            String cleanEmail = info.email().trim().toLowerCase(Locale.ROOT);

            Optional<User> existingUserOpt = userRepository.findByEmail(cleanEmail);
            if (existingUserOpt.isPresent()) {
                if (!info.emailVerified()) {
                    throw new DomainException(
                            HttpStatus.CONFLICT,
                            "EMAIL_NOT_VERIFIED",
                            "OAuth email is not verified and cannot be linked to an existing account"
                    );
                }
                user = validateStatusAndReactivateIfNeeded(existingUserOpt.get(), now);
            } else {
                String emailPrefix = extractEmailPrefix(cleanEmail);
                String username = generateUniqueUsername(emailPrefix);
                String displayName = resolveDisplayName(info.name(), command.name(), emailPrefix);

                User newUser = User.builder()
                        .username(username)
                        .name(displayName)
                        .email(cleanEmail)
                        .avatarUrl(info.avatarUrl())
                        .status(UserStatus.ACTIVE)
                        .globalRole(GlobalRole.USER)
                        .lifetimePoints(0)
                        .createdAt(now)
                        .updatedAt(now)
                        .build();
                user = userRepository.save(newUser);
            }

            oauthAccountRepository.save(
                    OAuthAccount.create(user.getId(), command.provider(), info.providerUserId())
            );
        }

        String accessToken = tokenService.generateAccessToken(user);
        String rawRefreshToken = tokenService.generateRefreshToken();
        String tokenHash = tokenService.hashToken(rawRefreshToken);
        Instant refreshTokenExpiresAt = now.plusSeconds(tokenService.getRefreshTokenExpirationSeconds());

        RefreshToken refreshToken = RefreshToken.builder()
                .userId(user.getId())
                .tokenHash(tokenHash)
                .expiresAt(refreshTokenExpiresAt)
                .createdAt(now)
                .deviceId(command.deviceId())
                .build();
        refreshTokenRepository.save(refreshToken);

        long expiresIn = user.getEffectiveGlobalRole().isAdminAccess()
                ? tokenService.getAccessTokenExpirationSeconds(user)
                : tokenService.getAccessTokenExpirationSeconds();

        return AuthResult.bearer(
                accessToken,
                rawRefreshToken,
                expiresIn,
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getName(),
                user.getEffectiveGlobalRole()
        );
    }

    private User validateStatusAndReactivateIfNeeded(User user, Instant now) {
        if (user.getStatus() == UserStatus.SUSPENDED
                || user.getStatus() == UserStatus.DELETED
                || user.getDeletedAt() != null) {
            throw new DomainException(HttpStatus.FORBIDDEN, "USER_SUSPENDED", "User account is suspended or deleted");
        }
        if (user.isDeactivated()) {
            user.setStatus(UserStatus.ACTIVE);
            user.setDeactivatedAt(null);
            user.setUpdatedAt(now);
            return userRepository.save(user);
        }
        return user;
    }

    private String extractEmailPrefix(String cleanEmail) {
        int atIndex = cleanEmail.indexOf('@');
        return atIndex > 0 ? cleanEmail.substring(0, atIndex) : cleanEmail;
    }

    private String generateUniqueUsername(String emailPrefix) {
        String sanitized = emailPrefix.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_.]", "");
        if (sanitized.isBlank()) {
            sanitized = "user";
        }
        if (sanitized.length() > MAX_USERNAME_LENGTH) {
            sanitized = sanitized.substring(0, MAX_USERNAME_LENGTH);
        }
        StringBuilder baseBuilder = new StringBuilder(sanitized);
        while (baseBuilder.length() < MIN_USERNAME_LENGTH) {
            baseBuilder.append('0');
        }
        String base = baseBuilder.toString();

        String candidate = base;
        int suffix = 1;
        while (userRepository.existsByUsername(candidate)) {
            String suffixStr = String.valueOf(suffix++);
            int maxBaseLength = MAX_USERNAME_LENGTH - suffixStr.length();
            String prefix = base.length() > maxBaseLength ? base.substring(0, maxBaseLength) : base;
            candidate = prefix + suffixStr;
        }
        return candidate;
    }

    private String resolveDisplayName(String providerName, String requestName, String fallbackPrefix) {
        String chosen;
        if (providerName != null && !providerName.isBlank()) {
            chosen = providerName.trim();
        } else if (requestName != null && !requestName.isBlank()) {
            chosen = requestName.trim();
        } else if (fallbackPrefix != null && !fallbackPrefix.isBlank()) {
            chosen = fallbackPrefix.trim();
        } else {
            chosen = "StudyWithUs User";
        }
        return chosen.length() > MAX_NAME_LENGTH ? chosen.substring(0, MAX_NAME_LENGTH) : chosen;
    }
}

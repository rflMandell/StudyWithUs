package com.studywithus.identity.application;

import com.studywithus.identity.domain.GlobalRole;
import com.studywithus.identity.domain.OAuthAccount;
import com.studywithus.identity.domain.OAuthAccountRepository;
import com.studywithus.identity.domain.OAuthProvider;
import com.studywithus.identity.domain.RefreshToken;
import com.studywithus.identity.domain.RefreshTokenRepository;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.identity.domain.UserStatus;
import com.studywithus.shared.domain.DomainException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OAuthLoginUseCaseTest {

    @Mock
    private OAuthTokenVerifierPort oauthTokenVerifierPort;

    @Mock
    private OAuthAccountRepository oauthAccountRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    @Mock
    private TokenServicePort tokenService;

    @InjectMocks
    private OAuthLoginUseCase oauthLoginUseCase;

    private void stubTokenIssuance(User expectedUser) {
        when(tokenService.generateAccessToken(expectedUser)).thenReturn("access-jwt");
        when(tokenService.generateRefreshToken()).thenReturn("refresh-raw");
        when(tokenService.hashToken("refresh-raw")).thenReturn("refresh-hash");
        when(tokenService.getAccessTokenExpirationSeconds()).thenReturn(900L);
        when(tokenService.getRefreshTokenExpirationSeconds()).thenReturn(604800L);
    }

    @Test
    @DisplayName("Should create new Google user with unique username on collision and save OAuth link")
    void createNewGoogleUserWithUsernameCollision() {
        OAuthLoginCommand command = new OAuthLoginCommand(OAuthProvider.GOOGLE, "google-id-token", null, "ios-1");
        OAuthUserInfo info = new OAuthUserInfo(
                OAuthProvider.GOOGLE,
                "google-uid-1",
                "Maria+Study@University.BR",
                true,
                "Maria Silva",
                "https://cdn.example.com/maria.png"
        );

        when(oauthTokenVerifierPort.verify(OAuthProvider.GOOGLE, "google-id-token")).thenReturn(info);
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.GOOGLE, "google-uid-1"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("maria+study@university.br")).thenReturn(Optional.empty());
        when(userRepository.existsByUsername("mariastudy")).thenReturn(true);
        when(userRepository.existsByUsername("mariastudy1")).thenReturn(false);

        UUID createdUserId = UUID.randomUUID();
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(createdUserId);
            stubTokenIssuance(user);
            return user;
        });

        AuthResult result = oauthLoginUseCase.execute(command);

        assertThat(result.userId()).isEqualTo(createdUserId);
        assertThat(result.username()).isEqualTo("mariastudy1");
        assertThat(result.email()).isEqualTo("maria+study@university.br");
        assertThat(result.name()).isEqualTo("Maria Silva");
        assertThat(result.accessToken()).isEqualTo("access-jwt");
        assertThat(result.refreshToken()).isEqualTo("refresh-raw");
        assertThat(result.tokenType()).isEqualTo("Bearer");

        ArgumentCaptor<OAuthAccount> accountCaptor = ArgumentCaptor.forClass(OAuthAccount.class);
        verify(oauthAccountRepository).save(accountCaptor.capture());
        assertThat(accountCaptor.getValue().getUserId()).isEqualTo(createdUserId);
        assertThat(accountCaptor.getValue().getProvider()).isEqualTo(OAuthProvider.GOOGLE);
        assertThat(accountCaptor.getValue().getProviderUserId()).isEqualTo("google-uid-1");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("Should create new Apple user falling back to request name when provider omits name")
    void createNewAppleUserWithRequestNameFallback() {
        OAuthLoginCommand command = new OAuthLoginCommand(OAuthProvider.APPLE, "apple-id-token", "Ana Costa", "ios-2");
        OAuthUserInfo info = new OAuthUserInfo(
                OAuthProvider.APPLE,
                "apple-uid-99",
                "ab@privaterelay.appleid.com",
                true,
                null,
                null
        );

        when(oauthTokenVerifierPort.verify(OAuthProvider.APPLE, "apple-id-token")).thenReturn(info);
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.APPLE, "apple-uid-99"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("ab@privaterelay.appleid.com")).thenReturn(Optional.empty());
        when(userRepository.existsByUsername("ab0")).thenReturn(false);

        UUID createdUserId = UUID.randomUUID();
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(createdUserId);
            stubTokenIssuance(user);
            return user;
        });

        AuthResult result = oauthLoginUseCase.execute(command);

        assertThat(result.username()).isEqualTo("ab0");
        assertThat(result.name()).isEqualTo("Ana Costa");
    }

    @Test
    @DisplayName("Should authenticate returning linked OAuth user without creating duplicate user")
    void loginReturningLinkedUser() {
        UUID userId = UUID.randomUUID();
        User existingUser = User.builder()
                .id(userId)
                .username("existing_user")
                .name("Existing User")
                .email("existing@example.com")
                .status(UserStatus.ACTIVE)
                .globalRole(GlobalRole.USER)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        OAuthAccount existingAccount = OAuthAccount.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .provider(OAuthProvider.GOOGLE)
                .providerUserId("google-uid-existing")
                .createdAt(Instant.now())
                .build();

        when(oauthTokenVerifierPort.verify(OAuthProvider.GOOGLE, "valid-token"))
                .thenReturn(new OAuthUserInfo(OAuthProvider.GOOGLE, "google-uid-existing", "existing@example.com", true, "Existing", null));
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.GOOGLE, "google-uid-existing"))
                .thenReturn(Optional.of(existingAccount));
        when(userRepository.findById(userId)).thenReturn(Optional.of(existingUser));
        stubTokenIssuance(existingUser);

        AuthResult result = oauthLoginUseCase.execute(new OAuthLoginCommand(OAuthProvider.GOOGLE, "valid-token", null, "android-1"));

        assertThat(result.userId()).isEqualTo(userId);
        assertThat(result.username()).isEqualTo("existing_user");
        verify(userRepository, never()).save(any(User.class));
        verify(oauthAccountRepository, never()).save(any(OAuthAccount.class));
    }

    @Test
    @DisplayName("Should link OAuth account to existing user when email is verified")
    void linkExistingVerifiedEmailAccount() {
        UUID userId = UUID.randomUUID();
        User existingUser = User.builder()
                .id(userId)
                .username("verified_user")
                .name("Verified User")
                .email("verified@example.com")
                .status(UserStatus.ACTIVE)
                .globalRole(GlobalRole.USER)
                .build();

        when(oauthTokenVerifierPort.verify(OAuthProvider.GOOGLE, "valid-token"))
                .thenReturn(new OAuthUserInfo(OAuthProvider.GOOGLE, "google-new-sub", "verified@example.com", true, "Verified", null));
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.GOOGLE, "google-new-sub"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("verified@example.com")).thenReturn(Optional.of(existingUser));
        stubTokenIssuance(existingUser);

        AuthResult result = oauthLoginUseCase.execute(new OAuthLoginCommand(OAuthProvider.GOOGLE, "valid-token", null, null));

        assertThat(result.userId()).isEqualTo(userId);
        verify(oauthAccountRepository).save(any(OAuthAccount.class));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    @DisplayName("Should throw 409 CONFLICT when linking unverified OAuth email to existing account")
    void rejectUnverifiedEmailLink() {
        User existingUser = User.builder()
                .id(UUID.randomUUID())
                .username("victim")
                .email("victim@example.com")
                .status(UserStatus.ACTIVE)
                .build();

        when(oauthTokenVerifierPort.verify(OAuthProvider.GOOGLE, "valid-token"))
                .thenReturn(new OAuthUserInfo(OAuthProvider.GOOGLE, "attacker-sub", "victim@example.com", false, "Attacker", null));
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.GOOGLE, "attacker-sub"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("victim@example.com")).thenReturn(Optional.of(existingUser));

        assertThatThrownBy(() -> oauthLoginUseCase.execute(new OAuthLoginCommand(OAuthProvider.GOOGLE, "valid-token", null, null)))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(de.getCode()).isEqualTo("EMAIL_NOT_VERIFIED");
                });
        verify(oauthAccountRepository, never()).save(any(OAuthAccount.class));
    }

    @Test
    @DisplayName("Should throw 403 FORBIDDEN when linked user is suspended")
    void rejectSuspendedUser() {
        UUID userId = UUID.randomUUID();
        User suspendedUser = User.builder()
                .id(userId)
                .username("banned_user")
                .email("banned@example.com")
                .status(UserStatus.SUSPENDED)
                .build();
        OAuthAccount existingAccount = OAuthAccount.create(userId, OAuthProvider.GOOGLE, "sub-banned");

        when(oauthTokenVerifierPort.verify(OAuthProvider.GOOGLE, "valid-token"))
                .thenReturn(new OAuthUserInfo(OAuthProvider.GOOGLE, "sub-banned", "banned@example.com", true, "Banned", null));
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.GOOGLE, "sub-banned"))
                .thenReturn(Optional.of(existingAccount));
        when(userRepository.findById(userId)).thenReturn(Optional.of(suspendedUser));

        assertThatThrownBy(() -> oauthLoginUseCase.execute(new OAuthLoginCommand(OAuthProvider.GOOGLE, "valid-token", null, null)))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(de.getCode()).isEqualTo("USER_SUSPENDED");
                });
    }

    @Test
    @DisplayName("Should reactivate deactivated user on OAuth login")
    void reactivateDeactivatedUser() {
        UUID userId = UUID.randomUUID();
        User deactivatedUser = User.builder()
                .id(userId)
                .username("sleeping_user")
                .name("Sleeping User")
                .email("sleep@example.com")
                .status(UserStatus.DEACTIVATED)
                .deactivatedAt(Instant.now().minusSeconds(3600))
                .globalRole(GlobalRole.USER)
                .build();
        OAuthAccount existingAccount = OAuthAccount.create(userId, OAuthProvider.APPLE, "sub-sleep");

        when(oauthTokenVerifierPort.verify(OAuthProvider.APPLE, "valid-token"))
                .thenReturn(new OAuthUserInfo(OAuthProvider.APPLE, "sub-sleep", "sleep@example.com", true, "Sleeping", null));
        when(oauthAccountRepository.findByProviderAndProviderUserId(OAuthProvider.APPLE, "sub-sleep"))
                .thenReturn(Optional.of(existingAccount));
        when(userRepository.findById(userId)).thenReturn(Optional.of(deactivatedUser));
        when(userRepository.save(deactivatedUser)).thenReturn(deactivatedUser);
        stubTokenIssuance(deactivatedUser);

        AuthResult result = oauthLoginUseCase.execute(new OAuthLoginCommand(OAuthProvider.APPLE, "valid-token", null, null));

        assertThat(result.userId()).isEqualTo(userId);
        assertThat(deactivatedUser.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(deactivatedUser.getDeactivatedAt()).isNull();
        verify(userRepository).save(deactivatedUser);
    }
}

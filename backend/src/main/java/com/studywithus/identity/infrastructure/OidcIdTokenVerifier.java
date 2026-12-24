package com.studywithus.identity.infrastructure;

import com.studywithus.identity.application.OAuthTokenVerifierPort;
import com.studywithus.identity.application.OAuthUserInfo;
import com.studywithus.identity.domain.OAuthProvider;
import com.studywithus.shared.domain.DomainException;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Header;
import io.jsonwebtoken.JwsHeader;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.security.Key;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Slf4j
@Component
public class OidcIdTokenVerifier implements OAuthTokenVerifierPort {

    private static final Set<String> ALLOWED_ALGORITHMS = Set.of("RS256", "RS384", "RS512");
    private static final Set<String> GOOGLE_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final Set<String> APPLE_ISSUERS = Set.of("https://appleid.apple.com");
    private static final Duration CACHE_TTL = Duration.ofHours(1);
    private static final long CLOCK_SKEW_SECONDS = 60L;

    private final JwksKeyProvider jwksKeyProvider;
    private final Set<String> googleClientIds;
    private final String googleJwksUri;
    private final Set<String> appleClientIds;
    private final String appleJwksUri;
    private final ConcurrentHashMap<String, CachedJwks> jwksCache = new ConcurrentHashMap<>();

    public OidcIdTokenVerifier(
            JwksKeyProvider jwksKeyProvider,
            @Value("${app.oauth.google.client-ids:}") String googleClientIds,
            @Value("${app.oauth.google.jwks-uri:https://www.googleapis.com/oauth2/v3/certs}") String googleJwksUri,
            @Value("${app.oauth.apple.client-ids:com.studywithus.app}") String appleClientIds,
            @Value("${app.oauth.apple.jwks-uri:https://appleid.apple.com/auth/keys}") String appleJwksUri
    ) {
        this.jwksKeyProvider = jwksKeyProvider;
        this.googleClientIds = parseClientIds(googleClientIds);
        this.googleJwksUri = googleJwksUri;
        this.appleClientIds = parseClientIds(appleClientIds);
        this.appleJwksUri = appleJwksUri;
    }

    @Override
    public OAuthUserInfo verify(OAuthProvider provider, String idToken) {
        if (provider == null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_OAUTH_PROVIDER", "OAuth provider is required");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_OAUTH_TOKEN", "OAuth ID token is required");
        }

        Set<String> allowedClientIds = getClientIds(provider);
        if (allowedClientIds.isEmpty()) {
            throw new DomainException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "OAUTH_PROVIDER_NOT_CONFIGURED",
                    "OAuth provider " + provider + " is not configured"
            );
        }

        String jwksUri = getJwksUri(provider);
        Set<String> allowedIssuers = getAllowedIssuers(provider);

        Claims claims;
        try {
            claims = Jwts.parser()
                    .clockSkewSeconds(CLOCK_SKEW_SECONDS)
                    .keyLocator(header -> resolveSigningKey(jwksUri, header))
                    .build()
                    .parseSignedClaims(idToken)
                    .getPayload();
        } catch (DomainException ex) {
            throw ex;
        } catch (JwtException | IllegalArgumentException ex) {
            log.debug("Rejected invalid {} OAuth ID token: {}", provider, ex.getMessage());
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "Invalid or expired OAuth ID token");
        }

        if (claims.getExpiration() == null) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "OAuth ID token is missing expiration claim");
        }

        String issuer = claims.getIssuer();
        if (issuer == null || !allowedIssuers.contains(issuer)) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "Invalid OAuth ID token issuer");
        }

        Set<String> audiences = claims.getAudience();
        if (audiences == null || audiences.isEmpty() || Collections.disjoint(audiences, allowedClientIds)) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "Invalid OAuth ID token audience");
        }

        String subject = claims.getSubject();
        if (subject == null || subject.isBlank()) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "OAuth ID token is missing subject claim");
        }

        String email = claims.get("email", String.class);
        boolean emailVerified = parseEmailVerified(claims.get("email_verified"));
        String name = claims.get("name", String.class);
        String avatarUrl = claims.get("picture", String.class);

        return new OAuthUserInfo(provider, subject.trim(), email, emailVerified, name, avatarUrl);
    }

    private Key resolveSigningKey(String jwksUri, Header header) {
        if (!(header instanceof JwsHeader jwsHeader)) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_OAUTH_TOKEN", "OAuth token must be a signed JWS");
        }

        String algorithm = jwsHeader.getAlgorithm();
        if (algorithm == null || !ALLOWED_ALGORITHMS.contains(algorithm)) {
            throw new DomainException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_OAUTH_TOKEN",
                    "Unsupported OAuth token signing algorithm"
            );
        }

        String keyId = jwsHeader.getKeyId();
        if (keyId == null || keyId.isBlank()) {
            throw new DomainException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_OAUTH_TOKEN",
                    "OAuth token header is missing key ID"
            );
        }

        RSAPublicKey key = lookupKey(jwksUri, keyId);
        if (key == null) {
            throw new DomainException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_OAUTH_TOKEN",
                    "OAuth token signing key not recognized"
            );
        }
        return key;
    }

    private RSAPublicKey lookupKey(String jwksUri, String keyId) {
        Instant now = Instant.now();
        CachedJwks cached = jwksCache.get(jwksUri);
        boolean refreshed = false;

        if (cached == null || !cached.expiresAt().isAfter(now)) {
            cached = refreshCache(jwksUri, now);
            refreshed = true;
        }

        RSAPublicKey key = cached.keys().get(keyId);
        if (key == null && !refreshed) {
            cached = refreshCache(jwksUri, now);
            key = cached.keys().get(keyId);
        }
        return key;
    }

    private CachedJwks refreshCache(String jwksUri, Instant now) {
        Map<String, RSAPublicKey> fetched = jwksKeyProvider.fetchKeys(jwksUri);
        Map<String, RSAPublicKey> safeKeys = fetched != null ? Map.copyOf(fetched) : Map.of();
        CachedJwks updated = new CachedJwks(safeKeys, now.plus(CACHE_TTL));
        jwksCache.put(jwksUri, updated);
        return updated;
    }

    private Set<String> getClientIds(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> googleClientIds;
            case APPLE -> appleClientIds;
        };
    }

    private String getJwksUri(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> googleJwksUri;
            case APPLE -> appleJwksUri;
        };
    }

    private Set<String> getAllowedIssuers(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> GOOGLE_ISSUERS;
            case APPLE -> APPLE_ISSUERS;
        };
    }

    private Set<String> parseClientIds(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(id -> !id.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    private boolean parseEmailVerified(Object value) {
        if (value instanceof Boolean boolValue) {
            return boolValue;
        }
        if (value instanceof String strValue) {
            return Boolean.parseBoolean(strValue.trim());
        }
        return false;
    }

    private record CachedJwks(Map<String, RSAPublicKey> keys, Instant expiresAt) {
    }
}

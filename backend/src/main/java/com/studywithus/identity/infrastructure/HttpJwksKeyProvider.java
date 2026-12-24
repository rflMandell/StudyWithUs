package com.studywithus.identity.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.shared.domain.DomainException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@Component
public class HttpJwksKeyProvider implements JwksKeyProvider {

    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public HttpJwksKeyProvider(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .build();
    }

    @Override
    public Map<String, RSAPublicKey> fetchKeys(String jwksUri) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(jwksUri))
                    .timeout(TIMEOUT)
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("JWKS endpoint {} returned HTTP {}", jwksUri, response.statusCode());
                throw new DomainException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "OAUTH_JWKS_UNAVAILABLE",
                        "Failed to retrieve OAuth signing keys"
                );
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode keysNode = root != null ? root.get("keys") : null;
            if (keysNode == null || !keysNode.isArray()) {
                log.warn("JWKS response from {} missing 'keys' array", jwksUri);
                throw new DomainException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "OAUTH_JWKS_UNAVAILABLE",
                        "Invalid OAuth JWKS payload"
                );
            }

            KeyFactory keyFactory = KeyFactory.getInstance("RSA");
            Base64.Decoder urlDecoder = Base64.getUrlDecoder();
            Map<String, RSAPublicKey> result = new HashMap<>();

            for (JsonNode keyNode : keysNode) {
                String kty = textOrNull(keyNode, "kty");
                String kid = textOrNull(keyNode, "kid");
                String n = textOrNull(keyNode, "n");
                String e = textOrNull(keyNode, "e");

                if (!"RSA".equals(kty) || isBlank(kid) || isBlank(n) || isBlank(e)) {
                    continue;
                }

                BigInteger modulus = new BigInteger(1, urlDecoder.decode(n));
                BigInteger exponent = new BigInteger(1, urlDecoder.decode(e));
                RSAPublicKey publicKey = (RSAPublicKey) keyFactory.generatePublic(new RSAPublicKeySpec(modulus, exponent));
                result.put(kid, publicKey);
            }

            return Map.copyOf(result);
        } catch (DomainException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.warn("Interrupted while fetching JWKS from {}", jwksUri, ex);
            throw new DomainException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "OAUTH_JWKS_UNAVAILABLE",
                    "Interrupted while retrieving OAuth signing keys"
            );
        } catch (Exception ex) {
            log.warn("Failed to fetch or parse JWKS from {}", jwksUri, ex);
            throw new DomainException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "OAUTH_JWKS_UNAVAILABLE",
                    "Failed to retrieve OAuth signing keys"
            );
        }
    }

    private String textOrNull(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value != null && value.isTextual() ? value.asText() : null;
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}

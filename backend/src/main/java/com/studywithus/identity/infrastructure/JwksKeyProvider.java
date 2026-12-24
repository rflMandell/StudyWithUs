package com.studywithus.identity.infrastructure;

import java.security.interfaces.RSAPublicKey;
import java.util.Map;

public interface JwksKeyProvider {
    Map<String, RSAPublicKey> fetchKeys(String jwksUri);
}

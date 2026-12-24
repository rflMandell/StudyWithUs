package com.studywithus.identity.application;

import com.studywithus.identity.domain.OAuthProvider;

public interface OAuthTokenVerifierPort {
    OAuthUserInfo verify(OAuthProvider provider, String idToken);
}

package com.studywithus.shared.presentation;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConfigurationProperties(prefix = "app.deep-links")
@Getter
@Setter
public class DeepLinkProperties {

    private Ios ios = new Ios();
    private Android android = new Android();

    @Getter
    @Setter
    public static class Ios {
        private String teamId = "TEAMID0000";
        private String bundleId = "com.studywithus.app";
        private List<String> paths = List.of("/posts/*", "/u/*", "/communities/*");

        public String appId() {
            return teamId + "." + bundleId;
        }
    }

    @Getter
    @Setter
    public static class Android {
        private String packageName = "com.studywithus.app";
        private List<String> sha256CertFingerprints = List.of();
    }
}

package com.studywithus.notification.infrastructure;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

@Slf4j
@Configuration
@ConditionalOnProperty(name = "app.push.fcm.enabled", havingValue = "true")
public class FirebaseMessagingConfig {

    @Bean
    public FirebaseMessaging firebaseMessaging(
            @Value("${app.push.fcm.credentials-path:}") String credentialsPath,
            @Value("${app.push.fcm.credentials-json:}") String credentialsJson
    ) {
        try {
            FirebaseApp app = FirebaseApp.getApps().stream()
                    .filter(existing -> FirebaseApp.DEFAULT_APP_NAME.equals(existing.getName()))
                    .findFirst()
                    .orElse(null);

            if (app == null) {
                boolean hasJson = credentialsJson != null && !credentialsJson.isBlank();
                boolean hasPath = credentialsPath != null && !credentialsPath.isBlank();
                if (!hasJson && !hasPath) {
                    log.warn("FCM push notifications enabled, but neither credentials-json nor credentials-path is configured. Push delivery will be skipped.");
                    return null;
                }

                try (InputStream stream = hasJson
                        ? new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8))
                        : new FileInputStream(credentialsPath)) {
                    GoogleCredentials credentials = GoogleCredentials.fromStream(stream);
                    FirebaseOptions options = FirebaseOptions.builder()
                            .setCredentials(credentials)
                            .build();
                    app = FirebaseApp.initializeApp(options);
                    log.info("Initialized FirebaseApp for push notifications (source={})", hasJson ? "json" : "path");
                }
            }

            return FirebaseMessaging.getInstance(app);
        } catch (Exception ex) {
            log.warn("Failed to initialize FirebaseMessaging; push delivery will be skipped: {}", ex.getMessage());
            return null;
        }
    }
}

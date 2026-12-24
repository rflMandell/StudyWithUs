package com.studywithus.notification.domain;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

public record PushMessage(
        String title,
        String body,
        Map<String, String> data
) {
    public PushMessage {
        if (data == null || data.isEmpty()) {
            data = Map.of();
        } else {
            Map<String, String> copy = new LinkedHashMap<>();
            data.forEach((key, value) -> {
                if (key != null && value != null) {
                    copy.put(key, value);
                }
            });
            data = Collections.unmodifiableMap(copy);
        }
    }
}

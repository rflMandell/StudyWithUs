package com.studywithus.shared.presentation;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/.well-known")
@RequiredArgsConstructor
public class WellKnownController {

    private static final CacheControl PUBLIC_ONE_HOUR = CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic();
    private static final String ANDROID_HANDLE_ALL_URLS = "delegate_permission/common.handle_all_urls";

    private final DeepLinkProperties properties;

    @GetMapping(value = "/apple-app-site-association", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> appleAppSiteAssociation() {
        DeepLinkProperties.Ios ios = properties.getIos();
        String appId = ios.appId();

        List<Map<String, String>> components = filterNonBlank(ios.getPaths()).stream()
                .map(path -> Map.of("/", path))
                .toList();

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("appIDs", List.of(appId));
        detail.put("components", components);

        Map<String, Object> applinks = new LinkedHashMap<>();
        applinks.put("apps", List.of());
        applinks.put("details", List.of(detail));

        Map<String, Object> webcredentials = new LinkedHashMap<>();
        webcredentials.put("apps", List.of(appId));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("applinks", applinks);
        body.put("webcredentials", webcredentials);

        return ResponseEntity.ok()
                .cacheControl(PUBLIC_ONE_HOUR)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body);
    }

    @GetMapping(value = "/assetlinks.json", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<Map<String, Object>>> assetLinks() {
        DeepLinkProperties.Android android = properties.getAndroid();
        List<String> fingerprints = filterNonBlank(android.getSha256CertFingerprints());

        Map<String, Object> target = new LinkedHashMap<>();
        target.put("namespace", "android_app");
        target.put("package_name", android.getPackageName());
        target.put("sha256_cert_fingerprints", fingerprints);

        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("relation", List.of(ANDROID_HANDLE_ALL_URLS));
        entry.put("target", target);

        return ResponseEntity.ok()
                .cacheControl(PUBLIC_ONE_HOUR)
                .contentType(MediaType.APPLICATION_JSON)
                .body(List.of(entry));
    }

    private List<String> filterNonBlank(List<String> values) {
        if (values == null) {
            return List.of();
        }
        return values.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .toList();
    }
}

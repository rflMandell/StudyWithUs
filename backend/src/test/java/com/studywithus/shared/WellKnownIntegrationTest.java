package com.studywithus.shared;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WellKnownIntegrationTest {

    private static final String TEST_IOS_APP_ID = "TESTTEAM12.com.studywithus.app";
    private static final String TEST_ANDROID_FINGERPRINT =
            "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99";

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("GET /.well-known/apple-app-site-association returns public AASA JSON without auth")
    void appleAppSiteAssociationShouldReturnValidPublicJson() throws Exception {
        mockMvc.perform(get("/.well-known/apple-app-site-association"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("max-age=3600")))
                .andExpect(jsonPath("$.applinks.apps").isArray())
                .andExpect(jsonPath("$.applinks.details[0].appIDs[0]").value(TEST_IOS_APP_ID))
                .andExpect(jsonPath("$.applinks.details[0].components[*]['/']",
                        hasItems("/posts/*", "/u/*", "/communities/*")))
                .andExpect(jsonPath("$.webcredentials.apps[0]").value(TEST_IOS_APP_ID));
    }

    @Test
    @DisplayName("GET /.well-known/assetlinks.json returns public Android Asset Links JSON without auth")
    void assetLinksShouldReturnValidPublicJson() throws Exception {
        mockMvc.perform(get("/.well-known/assetlinks.json"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("max-age=3600")))
                .andExpect(jsonPath("$[0].relation[0]").value("delegate_permission/common.handle_all_urls"))
                .andExpect(jsonPath("$[0].target.namespace").value("android_app"))
                .andExpect(jsonPath("$[0].target.package_name").value("com.studywithus.app"))
                .andExpect(jsonPath("$[0].target.sha256_cert_fingerprints[0]").value(TEST_ANDROID_FINGERPRINT));
    }
}

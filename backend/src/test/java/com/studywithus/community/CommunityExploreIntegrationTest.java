package com.studywithus.community;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.presentation.CommunityResponse;
import com.studywithus.community.presentation.CreateCommunityRequest;
import com.studywithus.community.presentation.UpdateCommunityRequest;
import com.studywithus.identity.presentation.AuthResponse;
import com.studywithus.identity.presentation.RegisterRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.UUID;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CommunityExploreIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private static String ownerToken;
    private static String memberToken;
    private static String thirdUserToken;

    private static UUID publicWeeklyId;     // "zeta Explore" (3 members, WEEKLY, PUBLIC)
    private static UUID privateMonthlyId;   // "Alpha Explore" (2 members, MONTHLY, PRIVATE)
    private static UUID publicAllTimeId;    // "Beta Explore" (1 member, ALL_TIME, PUBLIC)

    @Test
    @Order(1)
    @DisplayName("Setup: register users and create communities with different visibilities, ranking types, and member counts")
    void setup_usersAndCommunities() throws Exception {
        ownerToken = registerUser("explore_owner", "explore_owner@uni.edu");
        memberToken = registerUser("explore_member", "explore_member@uni.edu");
        thirdUserToken = registerUser("explore_third", "explore_third@uni.edu");

        // 1. Public WEEKLY community (created first) -> 3 members (owner + member + third)
        publicWeeklyId = createCommunity(
                ownerToken,
                "zeta Explore",
                "Algorithm practice group",
                CommunityVisibility.PUBLIC
        );
        mockMvc.perform(post("/api/v1/communities/" + publicWeeklyId + "/members")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/communities/" + publicWeeklyId + "/members")
                        .header("Authorization", "Bearer " + thirdUserToken))
                .andExpect(status().isCreated());

        // 2. Private MONTHLY community (created second) -> 2 members (member is OWNER, ownerToken is MEMBER)
        privateMonthlyId = createCommunity(
                memberToken,
                "Alpha Explore",
                "Private calculus focus",
                CommunityVisibility.PRIVATE
        );
        patchRankingType(memberToken, privateMonthlyId, "MONTHLY");
        mockMvc.perform(post("/api/v1/communities/" + privateMonthlyId + "/members")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isBadRequest()); // private requires join request

        // Request & approve ownerToken into privateMonthlyId
        MvcResult joinReqRes = mockMvc.perform(post("/api/v1/communities/" + privateMonthlyId + "/join-requests")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isCreated())
                .andReturn();
        String requestId = objectMapper.readTree(joinReqRes.getResponse().getContentAsString()).get("id").asText();
        mockMvc.perform(post("/api/v1/communities/" + privateMonthlyId + "/join-requests/" + requestId + "/approve")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isOk());

        // 3. Public ALL_TIME community (created third/most recent) -> 1 member (thirdUserToken only)
        publicAllTimeId = createCommunity(
                thirdUserToken,
                "Beta Explore",
                "Physics marathon",
                CommunityVisibility.PUBLIC
        );
        patchRankingType(thirdUserToken, publicAllTimeId, "ALL_TIME");
    }

    @Test
    @Order(2)
    @DisplayName("GET /api/v1/communities/me returns joined public and private communities, excludes unjoined, supports search")
    void myCommunities_returnsJoinedPublicAndPrivateAndSupportsSearch() throws Exception {
        // memberToken joined publicWeeklyId (MEMBER) and owns privateMonthlyId (OWNER), but NOT publicAllTimeId
        mockMvc.perform(get("/api/v1/communities/me")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content", hasSize(2)))
                // Ordered by createdAt DESC: privateMonthlyId was created after publicWeeklyId
                .andExpect(jsonPath("$.content[0].id").value(privateMonthlyId.toString()))
                .andExpect(jsonPath("$.content[0].visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.content[0].currentUserRole").value("OWNER"))
                .andExpect(jsonPath("$.content[0].membersCount").value(2))
                .andExpect(jsonPath("$.content[1].id").value(publicWeeklyId.toString()))
                .andExpect(jsonPath("$.content[1].visibility").value("PUBLIC"))
                .andExpect(jsonPath("$.content[1].currentUserRole").value("MEMBER"))
                .andExpect(jsonPath("$.content[1].membersCount").value(3));

        // Search on description (case-insensitive)
        mockMvc.perform(get("/api/v1/communities/me")
                        .header("Authorization", "Bearer " + memberToken)
                        .param("search", "CALCULUS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(privateMonthlyId.toString()));

        // thirdUserToken joined publicWeeklyId and owns publicAllTimeId
        mockMvc.perform(get("/api/v1/communities/me")
                        .header("Authorization", "Bearer " + thirdUserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].id").value(publicAllTimeId.toString()))
                .andExpect(jsonPath("$.content[1].id").value(publicWeeklyId.toString()));
    }

    @Test
    @Order(3)
    @DisplayName("GET /api/v1/communities returns both public and private when visibility is omitted and filters by visibility & rankingType")
    void explore_filtersByVisibilityAndRankingType() throws Exception {
        // Omitting visibility returns both PUBLIC and PRIVATE
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + thirdUserToken)
                        .param("search", "Explore")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[*].id", hasItem(publicWeeklyId.toString())))
                .andExpect(jsonPath("$.content[*].id", hasItem(privateMonthlyId.toString())))
                .andExpect(jsonPath("$.content[*].id", hasItem(publicAllTimeId.toString())));

        // visibility=PRIVATE
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + thirdUserToken)
                        .param("search", "Explore")
                        .param("visibility", "PRIVATE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(privateMonthlyId.toString()));

        // visibility=PUBLIC
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + thirdUserToken)
                        .param("search", "Explore")
                        .param("visibility", "PUBLIC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[*].id", not(hasItem(privateMonthlyId.toString()))));

        // rankingType=MONTHLY
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + thirdUserToken)
                        .param("search", "Explore")
                        .param("rankingType", "MONTHLY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(privateMonthlyId.toString()));

        // rankingType=ALL_TIME
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + thirdUserToken)
                        .param("search", "Explore")
                        .param("rankingType", "ALL_TIME"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(publicAllTimeId.toString()));
    }

    @Test
    @Order(4)
    @DisplayName("GET /api/v1/communities filters by membership (JOINED / NOT_JOINED) and sorts by RECENT, MOST_MEMBERS, NAME_ASC")
    void explore_filtersByMembershipAndSorts() throws Exception {
        // membership=JOINED for memberToken -> privateMonthlyId and publicWeeklyId
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + memberToken)
                        .param("search", "Explore")
                        .param("membership", "JOINED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[*].id", hasItem(privateMonthlyId.toString())))
                .andExpect(jsonPath("$.content[*].id", hasItem(publicWeeklyId.toString())))
                .andExpect(jsonPath("$.content[*].id", not(hasItem(publicAllTimeId.toString()))));

        // membership=NOT_JOINED for memberToken -> publicAllTimeId
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + memberToken)
                        .param("search", "Explore")
                        .param("membership", "NOT_JOINED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(publicAllTimeId.toString()));

        // sort=RECENT -> publicAllTimeId (3rd), privateMonthlyId (2nd), publicWeeklyId (1st)
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + ownerToken)
                        .param("search", "Explore")
                        .param("sort", "RECENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(publicAllTimeId.toString()))
                .andExpect(jsonPath("$.content[1].id").value(privateMonthlyId.toString()))
                .andExpect(jsonPath("$.content[2].id").value(publicWeeklyId.toString()));

        // sort=MOST_MEMBERS -> publicWeeklyId (3), privateMonthlyId (2), publicAllTimeId (1)
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + ownerToken)
                        .param("search", "Explore")
                        .param("sort", "MOST_MEMBERS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(publicWeeklyId.toString()))
                .andExpect(jsonPath("$.content[1].id").value(privateMonthlyId.toString()))
                .andExpect(jsonPath("$.content[2].id").value(publicAllTimeId.toString()));

        // sort=NAME_ASC -> case-insensitive: "Alpha Explore", "Beta Explore", "zeta Explore"
        mockMvc.perform(get("/api/v1/communities")
                        .header("Authorization", "Bearer " + ownerToken)
                        .param("search", "Explore")
                        .param("sort", "NAME_ASC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(privateMonthlyId.toString()))
                .andExpect(jsonPath("$.content[1].id").value(publicAllTimeId.toString()))
                .andExpect(jsonPath("$.content[2].id").value(publicWeeklyId.toString()));
    }

    private String registerUser(String username, String email) throws Exception {
        RegisterRequest req = new RegisterRequest(
                username,
                username,
                email,
                "password123",
                LocalDate.of(2000, 1, 1),
                "USP",
                "CS",
                "Goal",
                "Bio",
                "device-" + username
        );
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class).accessToken();
    }

    private UUID createCommunity(String token, String name, String description, CommunityVisibility visibility) throws Exception {
        CreateCommunityRequest req = new CreateCommunityRequest(
                name,
                description,
                null,
                visibility,
                "UTC"
        );
        MvcResult res = mockMvc.perform(post("/api/v1/communities")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), CommunityResponse.class).id();
    }

    private void patchRankingType(String token, UUID communityId, String rankingType) throws Exception {
        UpdateCommunityRequest req = new UpdateCommunityRequest(
                null, null, null, null, rankingType, null, null
        );
        mockMvc.perform(patch("/api/v1/communities/" + communityId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk());
    }
}

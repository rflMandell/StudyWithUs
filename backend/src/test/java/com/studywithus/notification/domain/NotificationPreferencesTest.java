package com.studywithus.notification.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class NotificationPreferencesTest {

    @Test
    @DisplayName("Should evaluate category enablement based on granular preference flags")
    void shouldEvaluateCategoryEnablement() {
        NotificationPreferences prefs = NotificationPreferences.createDefault(UUID.randomUUID());

        assertThat(prefs.isCategoryEnabled(NotificationType.NEW_COMMENT)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.COMMENT_REPLY)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.CHECKIN_LIKED)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.COMMENT_LIKED)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.NEW_FOLLOWER)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.FOLLOW_REQUEST)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.FOLLOW_REQUEST_ACCEPTED)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_PROMOTED)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_RELEGATED)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.STREAK_RISK)).isTrue();
        assertThat(prefs.isCategoryEnabled(NotificationType.CHALLENGE_COMPLETED)).isTrue();

        prefs.setCommentsEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.NEW_COMMENT)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.COMMENT_REPLY)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.CHECKIN_LIKED)).isTrue();

        prefs.setLikesEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.CHECKIN_LIKED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.COMMENT_LIKED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.NEW_FOLLOWER)).isTrue();

        prefs.setFollowsEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.NEW_FOLLOWER)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.FOLLOW_REQUEST)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.FOLLOW_REQUEST_ACCEPTED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_PROMOTED)).isTrue();

        prefs.setRankingEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.RANKING_UPDATED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_PROMOTED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_RELEGATED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.LEAGUE_STAYED)).isFalse();

        prefs.setStreakEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.STREAK_UPDATED)).isFalse();
        assertThat(prefs.isCategoryEnabled(NotificationType.STREAK_RISK)).isFalse();

        prefs.setChallengeEnabled(false);
        assertThat(prefs.isCategoryEnabled(NotificationType.CHALLENGE_COMPLETED)).isFalse();
    }
}

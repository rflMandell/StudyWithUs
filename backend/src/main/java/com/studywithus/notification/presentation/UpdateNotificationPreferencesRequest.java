package com.studywithus.notification.presentation;

import com.studywithus.notification.application.UpdateNotificationPreferencesCommand;

import java.util.UUID;

public record UpdateNotificationPreferencesRequest(
        Boolean commentsEnabled,
        Boolean rankingEnabled,
        Boolean challengeEnabled,
        Boolean invitationEnabled,
        Boolean reminderEnabled,
        Boolean streakEnabled,
        Boolean likesEnabled,
        Boolean followsEnabled
) {
    public UpdateNotificationPreferencesRequest(
            Boolean commentsEnabled,
            Boolean rankingEnabled,
            Boolean challengeEnabled,
            Boolean invitationEnabled,
            Boolean reminderEnabled,
            Boolean streakEnabled
    ) {
        this(commentsEnabled, rankingEnabled, challengeEnabled, invitationEnabled, reminderEnabled, streakEnabled, null, null);
    }

    public UpdateNotificationPreferencesCommand toCommand(UUID userId) {
        return new UpdateNotificationPreferencesCommand(
                userId,
                commentsEnabled,
                rankingEnabled,
                challengeEnabled,
                invitationEnabled,
                reminderEnabled,
                streakEnabled,
                likesEnabled,
                followsEnabled
        );
    }
}

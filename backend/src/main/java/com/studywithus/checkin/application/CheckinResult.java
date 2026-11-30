package com.studywithus.checkin.application;

import com.studywithus.checkin.domain.Checkin;
import com.studywithus.checkin.domain.CheckinMedia;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

public record CheckinResult(
        UUID id,
        UUID userId,
        UUID communityId,
        String caption,
        List<String> mediaKeys,
        long commentsCount,
        long likesCount,
        boolean likedByCurrentUser,
        boolean countsAsCheckin,
        Instant createdAt,
        Instant updatedAt,
        String authorName,
        String authorUsername,
        String authorAvatarUrl,
        Integer authorLevel,
        String authorTitle,
        String authorAvatarBorder,
        String communityName,
        String communityDescription,
        String communityImageUrl,
        String communityVisibility,
        Long communityMembersCount
) {
    public CheckinResult(
            UUID id,
            UUID userId,
            UUID communityId,
            String caption,
            List<String> mediaKeys,
            long commentsCount,
            long likesCount,
            boolean likedByCurrentUser,
            boolean countsAsCheckin,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(
                id, userId, communityId, caption, mediaKeys,
                commentsCount, likesCount, likedByCurrentUser, countsAsCheckin,
                createdAt, updatedAt,
                null, null, null, null, null, null,
                null, null, null, null, null
        );
    }

    public CheckinResult(
            UUID id,
            UUID userId,
            UUID communityId,
            String caption,
            List<String> mediaKeys,
            long commentsCount,
            long likesCount,
            boolean likedByCurrentUser,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(id, userId, communityId, caption, mediaKeys, commentsCount, likesCount, likedByCurrentUser, true, createdAt, updatedAt);
    }

    public static CheckinResult fromDomain(Checkin checkin) {
        return fromDomain(checkin, 0L, 0L, false);
    }

    public static CheckinResult fromDomain(Checkin checkin, long commentsCount) {
        return fromDomain(checkin, commentsCount, 0L, false);
    }

    public static CheckinResult fromDomain(
            Checkin checkin,
            long commentsCount,
            long likesCount,
            boolean likedByCurrentUser
    ) {
        return fromDomain(
                checkin,
                commentsCount,
                likesCount,
                likedByCurrentUser,
                null, null, null, null, null, null,
                null, null, null, null, null
        );
    }

    public static CheckinResult fromDomain(
            Checkin checkin,
            long commentsCount,
            long likesCount,
            boolean likedByCurrentUser,
            String authorName,
            String authorUsername,
            String authorAvatarUrl,
            Integer authorLevel,
            String authorTitle,
            String authorAvatarBorder,
            String communityName,
            String communityDescription,
            String communityImageUrl,
            String communityVisibility,
            Long communityMembersCount
    ) {
        List<String> keys = checkin.getMedia() != null
                ? checkin.getMedia().stream().map(CheckinMedia::getStorageKey).toList()
                : Collections.emptyList();

        return new CheckinResult(
                checkin.getId(),
                checkin.getUserId(),
                checkin.getCommunityId(),
                checkin.getCaption(),
                keys,
                commentsCount,
                likesCount,
                likedByCurrentUser,
                checkin.isCountsAsCheckin(),
                checkin.getCreatedAt(),
                checkin.getUpdatedAt(),
                authorName,
                authorUsername,
                authorAvatarUrl,
                authorLevel,
                authorTitle,
                authorAvatarBorder,
                communityName,
                communityDescription,
                communityImageUrl,
                communityVisibility,
                communityMembersCount
        );
    }
}

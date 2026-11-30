package com.studywithus.checkin.presentation;

import com.studywithus.checkin.application.CheckinResult;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

public record CheckinResponse(
        UUID id,
        UUID userId,
        UUID communityId,
        String caption,
        List<String> mediaKeys,
        List<String> mediaUrls,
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
    public static CheckinResponse from(CheckinResult result) {
        return from(result, null);
    }

    public static CheckinResponse from(CheckinResult result, Function<String, String> urlResolver) {
        List<String> urls = (urlResolver != null && result.mediaKeys() != null)
                ? result.mediaKeys().stream().map(urlResolver).toList()
                : Collections.emptyList();
        return new CheckinResponse(
                result.id(),
                result.userId(),
                result.communityId(),
                result.caption(),
                result.mediaKeys(),
                urls,
                result.commentsCount(),
                result.likesCount(),
                result.likedByCurrentUser(),
                result.countsAsCheckin(),
                result.createdAt(),
                result.updatedAt(),
                result.authorName(),
                result.authorUsername(),
                result.authorAvatarUrl(),
                result.authorLevel(),
                result.authorTitle(),
                result.authorAvatarBorder(),
                result.communityName(),
                result.communityDescription(),
                result.communityImageUrl(),
                result.communityVisibility(),
                result.communityMembersCount()
        );
    }
}

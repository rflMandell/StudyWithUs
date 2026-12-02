package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMember;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.shared.domain.DomainException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Set;

/**
 * Updates mutable community settings (name, description, visibility, timezone, ranking type,
 * and image/banner removal) when requested by the community owner.
 */
@Service
@RequiredArgsConstructor
public class UpdateCommunityUseCase {

    private static final Set<String> VALID_RANKING_TYPES = Set.of("WEEKLY", "MONTHLY", "ALL_TIME");

    private final CommunityRepository communityRepository;
    private final CommunityMemberRepository communityMemberRepository;
    private final MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @Transactional
    public CommunityResult execute(UpdateCommunityCommand command) {
        Community community = communityRepository.findById(command.communityId())
                .filter(Community::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND", "Community not found"));

        CommunityMember member = communityMemberRepository.findByCommunityIdAndUserId(command.communityId(), command.userId())
                .filter(CommunityMember::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Only community owners can update community settings"));

        if (!member.isOwner()) {
            throw new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Only community owners can update community settings");
        }

        if (command.name() != null) {
            String trimmedName = command.name().trim();
            if (trimmedName.length() < 2 || trimmedName.length() > 100) {
                throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_NAME", "Community name must be between 2 and 100 characters");
            }
            if (communityRepository.existsByNameIgnoreCaseAndIdNot(trimmedName, command.communityId())) {
                throw new DomainException(HttpStatus.CONFLICT, "COMMUNITY_NAME_ALREADY_EXISTS", "A community with this name already exists");
            }
            community.setName(trimmedName);
        }

        if (command.description() != null) {
            String trimmedDescription = command.description().trim();
            if (trimmedDescription.length() > 1000) {
                throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_DESCRIPTION", "Description must not exceed 1000 characters");
            }
            community.setDescription(trimmedDescription.isEmpty() ? null : trimmedDescription);
        }

        if (command.visibility() != null) {
            community.setVisibility(command.visibility());
        }

        if (command.timezone() != null && !command.timezone().isBlank()) {
            String tz = command.timezone().trim();
            try {
                ZoneId.of(tz);
            } catch (DateTimeException ex) {
                throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_TIMEZONE", "Invalid timezone: " + tz);
            }
            community.setTimezone(tz);
        }

        if (command.rankingType() != null && !command.rankingType().isBlank()) {
            String normalized = command.rankingType().trim().toUpperCase(Locale.ROOT);
            if (!VALID_RANKING_TYPES.contains(normalized)) {
                throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_RANKING_TYPE", "Ranking type must be WEEKLY, MONTHLY, or ALL_TIME");
            }
            community.setRankingType(normalized);
        }

        String previousImageUrl = null;
        if (Boolean.TRUE.equals(command.removeImage()) && community.getImageUrl() != null) {
            previousImageUrl = community.getImageUrl();
            community.setImageUrl(null);
        }

        String previousBannerUrl = null;
        if (Boolean.TRUE.equals(command.removeBanner()) && community.getBannerUrl() != null) {
            previousBannerUrl = community.getBannerUrl();
            community.setBannerUrl(null);
        }

        community.setUpdatedAt(Instant.now());
        Community saved = communityRepository.save(community);
        if (previousImageUrl != null) {
            markMediaOrphanedUseCase.markOrphanedByUrl(previousImageUrl);
        }
        if (previousBannerUrl != null) {
            markMediaOrphanedUseCase.markOrphanedByUrl(previousBannerUrl);
        }
        long membersCount = communityMemberRepository.countActiveMembers(command.communityId());
        return CommunityResult.from(saved, membersCount, member.getRole());
    }
}

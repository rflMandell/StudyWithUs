package com.studywithus.checkin.application;

import com.studywithus.checkin.domain.Checkin;
import com.studywithus.checkin.domain.CheckinLikeRepository;
import com.studywithus.checkin.domain.CheckinRepository;
import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.gamification.domain.LevelCosmeticCatalog;
import com.studywithus.gamification.domain.UserLevel;
import com.studywithus.gamification.domain.UserLevelRepository;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.social.domain.CommentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class GetCheckinDetailsUseCase implements UseCase<UUID, CheckinResult> {

    private final CheckinRepository checkinRepository;
    private final CommunityRepository communityRepository;
    private final CommunityMemberRepository communityMemberRepository;
    private final CheckinLikeRepository checkinLikeRepository;
    private final CommentRepository commentRepository;
    private final UserRepository userRepository;
    private final UserLevelRepository userLevelRepository;

    @Autowired
    public GetCheckinDetailsUseCase(
            CheckinRepository checkinRepository,
            CommunityRepository communityRepository,
            CommunityMemberRepository communityMemberRepository,
            @Autowired(required = false) CheckinLikeRepository checkinLikeRepository,
            @Autowired(required = false) CommentRepository commentRepository,
            @Autowired(required = false) UserRepository userRepository,
            @Autowired(required = false) UserLevelRepository userLevelRepository
    ) {
        this.checkinRepository = checkinRepository;
        this.communityRepository = communityRepository;
        this.communityMemberRepository = communityMemberRepository;
        this.checkinLikeRepository = checkinLikeRepository;
        this.commentRepository = commentRepository;
        this.userRepository = userRepository;
        this.userLevelRepository = userLevelRepository;
    }

    public GetCheckinDetailsUseCase(
            CheckinRepository checkinRepository,
            CommunityRepository communityRepository,
            CommunityMemberRepository communityMemberRepository
    ) {
        this(checkinRepository, communityRepository, communityMemberRepository, null, null, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public CheckinResult execute(UUID checkinId) {
        return execute(checkinId, null);
    }

    @Transactional(readOnly = true)
    public CheckinResult execute(UUID checkinId, UUID callerId) {
        Checkin checkin = checkinRepository.findById(checkinId)
                .filter(Checkin::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "CHECKIN_NOT_FOUND", "Checkin not found"));

        String communityName = null;
        String communityDescription = null;
        String communityImageUrl = null;
        String communityVisibility = null;
        Long communityMembersCount = null;

        if (checkin.getCommunityId() != null) {
            Community community = communityRepository.findById(checkin.getCommunityId())
                    .filter(Community::isActive)
                    .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND", "Community not found"));

            if (community.isPrivate()) {
                if (callerId == null || !communityMemberRepository.isUserActiveMember(community.getId(), callerId)) {
                    throw new DomainException(
                            HttpStatus.FORBIDDEN,
                            "COMMUNITY_ACCESS_DENIED",
                            "Only active members can view check-ins of a private community"
                    );
                }
            }

            communityName = community.getName();
            communityDescription = community.getDescription();
            communityImageUrl = community.getImageUrl();
            communityVisibility = community.getVisibility() != null ? community.getVisibility().name() : null;
            communityMembersCount = communityMemberRepository.countActiveMembers(community.getId());
        }

        long commentsCount = commentRepository != null ? commentRepository.countByCheckinId(checkin.getId()) : 0L;
        long likesCount = checkinLikeRepository != null ? checkinLikeRepository.countByCheckinId(checkin.getId()) : 0L;
        boolean likedByCaller = checkinLikeRepository != null && callerId != null
                && checkinLikeRepository.exists(checkin.getId(), callerId);

        User author = userRepository != null
                ? userRepository.findById(checkin.getUserId()).orElse(null)
                : null;
        UserLevel authorLevelEntity = userLevelRepository != null
                ? userLevelRepository.findByUserId(checkin.getUserId()).orElse(null)
                : null;

        String authorName = author != null ? author.getName() : "Usuário";
        String authorUsername = author != null ? author.getUsername() : "usuario";
        String authorAvatarUrl = author != null ? author.getAvatarUrl() : null;
        Integer authorLevel = authorLevelEntity != null ? authorLevelEntity.getCurrentLevel() : 1;
        String authorTitle = authorLevelEntity != null
                ? authorLevelEntity.getActiveTitle()
                : LevelCosmeticCatalog.getDefaultTitleForLevel(1);
        String authorAvatarBorder = authorLevelEntity != null
                ? authorLevelEntity.getActiveAvatarBorder()
                : LevelCosmeticCatalog.getDefaultBorderForLevel(1);

        return CheckinResult.fromDomain(
                checkin,
                commentsCount,
                likesCount,
                likedByCaller,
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

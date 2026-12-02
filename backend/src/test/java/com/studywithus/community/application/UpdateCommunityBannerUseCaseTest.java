package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMember;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.community.domain.CommunityRole;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.domain.MemberStatus;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
import com.studywithus.media.application.MediaAssetResult;
import com.studywithus.media.application.ValidateMediaOwnershipUseCase;
import com.studywithus.media.domain.MediaPurpose;
import com.studywithus.media.domain.MediaStatus;
import com.studywithus.shared.domain.DomainException;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UpdateCommunityBannerUseCaseTest {

    @Mock
    private CommunityRepository communityRepository;

    @Mock
    private CommunityMemberRepository communityMemberRepository;

    @Mock
    private ValidateMediaOwnershipUseCase validateMediaOwnershipUseCase;

    @Mock
    private MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @InjectMocks
    private UpdateCommunityBannerUseCase updateCommunityBannerUseCase;

    private UUID communityId;
    private UUID ownerId;
    private UUID mediaId;
    private Community community;
    private CommunityMember ownerMember;

    @BeforeEach
    void setUp() {
        communityId = UUID.randomUUID();
        ownerId = UUID.randomUUID();
        mediaId = UUID.randomUUID();

        community = Community.builder()
                .id(communityId)
                .name("Calculo 1 - Turma A")
                .visibility(CommunityVisibility.PUBLIC)
                .ownerId(ownerId)
                .rankingType("WEEKLY")
                .timezone("UTC")
                .createdAt(Instant.now().minusSeconds(3600))
                .updatedAt(Instant.now().minusSeconds(3600))
                .build();

        ownerMember = CommunityMember.builder()
                .communityId(communityId)
                .userId(ownerId)
                .role(CommunityRole.OWNER)
                .status(MemberStatus.ACTIVE)
                .joinedAt(Instant.now().minusSeconds(3600))
                .build();
    }

    @Test
    @DisplayName("OWNER associates COMMUNITY_BANNER media and updates bannerUrl")
    void ownerAssociatesBannerSuccessfully() {
        String bannerUrl = "http://localhost:8080/api/v1/media/public/uploads/community_banner/banner.webp";
        MediaAssetResult mediaResult = new MediaAssetResult(
                mediaId,
                ownerId,
                MediaPurpose.COMMUNITY_BANNER,
                MediaStatus.PROCESSED,
                "uploads/community_banner/banner.webp",
                "thumbnails/community_banner/banner.webp",
                bannerUrl,
                "http://localhost:8080/api/v1/media/public/thumbnails/community_banner/banner.webp",
                "image/webp",
                2048L,
                1200,
                400,
                Instant.now(),
                Instant.now(),
                Instant.now()
        );

        when(communityRepository.findById(communityId)).thenReturn(Optional.of(community));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));
        when(validateMediaOwnershipUseCase.validateAndResolveByMediaId(
                mediaId, ownerId, MediaPurpose.COMMUNITY_BANNER))
                .thenReturn(mediaResult);
        when(communityRepository.save(any(Community.class))).thenAnswer(inv -> inv.getArgument(0));
        when(communityMemberRepository.countActiveMembers(communityId)).thenReturn(7L);

        CommunityResult result = updateCommunityBannerUseCase.execute(communityId, ownerId, mediaId);

        assertThat(result.bannerUrl()).isEqualTo(bannerUrl);
        assertThat(result.membersCount()).isEqualTo(7L);
        assertThat(result.currentUserRole()).isEqualTo(CommunityRole.OWNER);
        verify(validateMediaOwnershipUseCase).validateAndResolveByMediaId(
                mediaId, ownerId, MediaPurpose.COMMUNITY_BANNER);
        verify(communityRepository).save(community);
    }

    @Test
    @DisplayName("ADMIN, MEMBER, inactive member, and non-member are rejected with 403 FORBIDDEN")
    void nonOwnerRejectedWithForbidden() {
        assertForbiddenForMember(CommunityRole.ADMIN, MemberStatus.ACTIVE);
        assertForbiddenForMember(CommunityRole.MEMBER, MemberStatus.ACTIVE);
        assertForbiddenForMember(CommunityRole.OWNER, MemberStatus.LEFT);

        UUID nonMemberId = UUID.randomUUID();
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(community));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, nonMemberId))
                .thenReturn(Optional.empty());

        assertDomainException(() -> updateCommunityBannerUseCase.execute(communityId, nonMemberId, mediaId),
                HttpStatus.FORBIDDEN, "FORBIDDEN");

        verifyNoInteractions(validateMediaOwnershipUseCase);
        verify(communityRepository, never()).save(any());
    }

    @Test
    @DisplayName("Missing or deleted community is rejected with 404 COMMUNITY_NOT_FOUND")
    void inactiveOrMissingCommunityRejected() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.empty());
        assertDomainException(() -> updateCommunityBannerUseCase.execute(communityId, ownerId, mediaId),
                HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND");

        community.setDeletedAt(Instant.now());
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(community));
        assertDomainException(() -> updateCommunityBannerUseCase.execute(communityId, ownerId, mediaId),
                HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND");

        verifyNoInteractions(validateMediaOwnershipUseCase);
        verify(communityRepository, never()).save(any());
    }

    private void assertForbiddenForMember(CommunityRole role, MemberStatus status) {
        UUID actorId = UUID.randomUUID();
        CommunityMember member = CommunityMember.builder()
                .communityId(communityId)
                .userId(actorId)
                .role(role)
                .status(status)
                .joinedAt(Instant.now())
                .build();

        when(communityRepository.findById(communityId)).thenReturn(Optional.of(community));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, actorId))
                .thenReturn(Optional.of(member));

        assertDomainException(() -> updateCommunityBannerUseCase.execute(communityId, actorId, mediaId),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    private static void assertDomainException(ThrowingCallable callable, HttpStatus status, String code) {
        assertThatThrownBy(callable)
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(status);
                    assertThat(de.getCode()).isEqualTo(code);
                });
    }
}

package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMember;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.community.domain.CommunityRole;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.domain.MemberStatus;
import com.studywithus.media.application.MarkMediaOrphanedUseCase;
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
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UpdateCommunityUseCaseTest {

    @Mock
    private CommunityRepository communityRepository;

    @Mock
    private CommunityMemberRepository communityMemberRepository;

    @Mock
    private MarkMediaOrphanedUseCase markMediaOrphanedUseCase;

    @InjectMocks
    private UpdateCommunityUseCase updateCommunityUseCase;

    private UUID communityId;
    private UUID ownerId;
    private Community existingCommunity;
    private CommunityMember ownerMember;

    @BeforeEach
    void setUp() {
        communityId = UUID.randomUUID();
        ownerId = UUID.randomUUID();
        existingCommunity = Community.builder()
                .id(communityId)
                .name("Calculo 1 - Turma A")
                .description("Original description")
                .imageUrl("https://cdn.example.com/cover.webp")
                .bannerUrl("https://cdn.example.com/banner.webp")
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
    @DisplayName("OWNER updates name, description, visibility, timezone, rankingType and removes image and banner")
    void ownerUpdatesAllFieldsAndRemovesMedia() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));
        when(communityRepository.existsByNameIgnoreCaseAndIdNot("Calculo 2 - Avancado", communityId))
                .thenReturn(false);
        when(communityRepository.save(any(Community.class))).thenAnswer(inv -> inv.getArgument(0));
        when(communityMemberRepository.countActiveMembers(communityId)).thenReturn(12L);

        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId,
                ownerId,
                "  Calculo 2 - Avancado  ",
                "  Nova descricao  ",
                CommunityVisibility.PRIVATE,
                "America/Sao_Paulo",
                "monthly",
                true,
                true
        );

        CommunityResult result = updateCommunityUseCase.execute(command);

        assertThat(result.id()).isEqualTo(communityId);
        assertThat(result.name()).isEqualTo("Calculo 2 - Avancado");
        assertThat(result.description()).isEqualTo("Nova descricao");
        assertThat(result.visibility()).isEqualTo(CommunityVisibility.PRIVATE);
        assertThat(result.timezone()).isEqualTo("America/Sao_Paulo");
        assertThat(result.rankingType()).isEqualTo("MONTHLY");
        assertThat(result.imageUrl()).isNull();
        assertThat(result.bannerUrl()).isNull();
        assertThat(result.membersCount()).isEqualTo(12L);
        assertThat(result.currentUserRole()).isEqualTo(CommunityRole.OWNER);

        verify(communityRepository).save(existingCommunity);
    }

    @Test
    @DisplayName("OWNER switches visibility from PRIVATE back to PUBLIC and preserves media when remove flags are false")
    void ownerSwitchesPrivateToPublicAndPreservesMedia() {
        existingCommunity.setVisibility(CommunityVisibility.PRIVATE);
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));
        when(communityRepository.save(any(Community.class))).thenAnswer(inv -> inv.getArgument(0));
        when(communityMemberRepository.countActiveMembers(communityId)).thenReturn(3L);

        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId,
                ownerId,
                null,
                null,
                CommunityVisibility.PUBLIC,
                null,
                "ALL_TIME",
                false,
                false
        );

        CommunityResult result = updateCommunityUseCase.execute(command);

        assertThat(result.visibility()).isEqualTo(CommunityVisibility.PUBLIC);
        assertThat(result.rankingType()).isEqualTo("ALL_TIME");
        assertThat(result.imageUrl()).isEqualTo("https://cdn.example.com/cover.webp");
        assertThat(result.bannerUrl()).isEqualTo("https://cdn.example.com/banner.webp");
    }

    @Test
    @DisplayName("ADMIN, MEMBER, inactive member, and non-member are rejected with 403 FORBIDDEN")
    void nonOwnerRejectedWithForbidden() {
        assertForbiddenForRole(CommunityRole.ADMIN, MemberStatus.ACTIVE);
        assertForbiddenForRole(CommunityRole.MEMBER, MemberStatus.ACTIVE);
        assertForbiddenForRole(CommunityRole.OWNER, MemberStatus.LEFT);

        UUID outsiderId = UUID.randomUUID();
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, outsiderId))
                .thenReturn(Optional.empty());

        UpdateCommunityCommand outsiderCommand = new UpdateCommunityCommand(
                communityId, outsiderId, "New Name", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(outsiderCommand),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        verify(communityRepository, never()).save(any());
    }

    @Test
    @DisplayName("Missing or deleted community is rejected with 404 COMMUNITY_NOT_FOUND")
    void communityNotFoundOrDeletedRejected() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.empty());
        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId, ownerId, "New Name", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(command),
                HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND");

        existingCommunity.setDeletedAt(Instant.now());
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        assertDomainException(() -> updateCommunityUseCase.execute(command),
                HttpStatus.NOT_FOUND, "COMMUNITY_NOT_FOUND");
    }

    @Test
    @DisplayName("Duplicate name is rejected with 409; keeping own name with different casing succeeds")
    void duplicateNameRejectedAndOwnNameCaseChangeSucceeds() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));

        when(communityRepository.existsByNameIgnoreCaseAndIdNot("Existing Group", communityId))
                .thenReturn(true);
        UpdateCommunityCommand duplicateCmd = new UpdateCommunityCommand(
                communityId, ownerId, "Existing Group", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(duplicateCmd),
                HttpStatus.CONFLICT, "COMMUNITY_NAME_ALREADY_EXISTS");

        when(communityRepository.existsByNameIgnoreCaseAndIdNot("calculo 1 - turma a", communityId))
                .thenReturn(false);
        when(communityRepository.save(any(Community.class))).thenAnswer(inv -> inv.getArgument(0));
        when(communityMemberRepository.countActiveMembers(communityId)).thenReturn(1L);

        UpdateCommunityCommand sameNameDifferentCaseCmd = new UpdateCommunityCommand(
                communityId, ownerId, "calculo 1 - turma a", null, null, null, null, null, null
        );
        CommunityResult result = updateCommunityUseCase.execute(sameNameDifferentCaseCmd);
        assertThat(result.name()).isEqualTo("calculo 1 - turma a");
    }

    @Test
    @DisplayName("Blank or too short/long name is rejected with 400 INVALID_COMMUNITY_NAME")
    void invalidNameRejected() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));

        UpdateCommunityCommand shortNameCmd = new UpdateCommunityCommand(
                communityId, ownerId, "A", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(shortNameCmd),
                HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_NAME");

        UpdateCommunityCommand blankNameCmd = new UpdateCommunityCommand(
                communityId, ownerId, "   ", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(blankNameCmd),
                HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_NAME");

        UpdateCommunityCommand longNameCmd = new UpdateCommunityCommand(
                communityId, ownerId, "A".repeat(101), null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(longNameCmd),
                HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_NAME");
    }

    @Test
    @DisplayName("Description > 1000 chars rejected with 400; blank description clears to null")
    void descriptionValidationAndClearToNull() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));

        UpdateCommunityCommand longDescCmd = new UpdateCommunityCommand(
                communityId, ownerId, null, "x".repeat(1001), null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(longDescCmd),
                HttpStatus.BAD_REQUEST, "INVALID_COMMUNITY_DESCRIPTION");

        when(communityRepository.save(any(Community.class))).thenAnswer(inv -> inv.getArgument(0));
        when(communityMemberRepository.countActiveMembers(communityId)).thenReturn(1L);

        UpdateCommunityCommand blankDescCmd = new UpdateCommunityCommand(
                communityId, ownerId, null, "   ", null, null, null, null, null
        );
        CommunityResult result = updateCommunityUseCase.execute(blankDescCmd);
        assertThat(result.description()).isNull();
    }

    @Test
    @DisplayName("Invalid timezone is rejected with 400 INVALID_TIMEZONE")
    void invalidTimezoneRejected() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));

        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId, ownerId, null, null, null, "Mars/Olympus_Mons", null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(command),
                HttpStatus.BAD_REQUEST, "INVALID_TIMEZONE");
    }

    @Test
    @DisplayName("Invalid rankingType is rejected with 400 INVALID_RANKING_TYPE")
    void invalidRankingTypeRejected() {
        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, ownerId))
                .thenReturn(Optional.of(ownerMember));

        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId, ownerId, null, null, null, null, "YEARLY", null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(command),
                HttpStatus.BAD_REQUEST, "INVALID_RANKING_TYPE");
    }

    private void assertForbiddenForRole(CommunityRole role, MemberStatus status) {
        UUID actorId = UUID.randomUUID();
        CommunityMember member = CommunityMember.builder()
                .communityId(communityId)
                .userId(actorId)
                .role(role)
                .status(status)
                .joinedAt(Instant.now())
                .build();

        when(communityRepository.findById(communityId)).thenReturn(Optional.of(existingCommunity));
        when(communityMemberRepository.findByCommunityIdAndUserId(communityId, actorId))
                .thenReturn(Optional.of(member));

        UpdateCommunityCommand command = new UpdateCommunityCommand(
                communityId, actorId, "New Name", null, null, null, null, null, null
        );
        assertDomainException(() -> updateCommunityUseCase.execute(command),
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

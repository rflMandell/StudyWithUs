package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMember;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRole;
import com.studywithus.shared.domain.PagedResult;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

final class CommunityListingSupport {

    private CommunityListingSupport() {
    }

    static PagedResult<CommunityResult> enrich(
            PagedResult<Community> pagedCommunities,
            UUID currentUserId,
            CommunityMemberRepository communityMemberRepository
    ) {
        List<Community> communities = pagedCommunities.content();
        if (communities.isEmpty()) {
            return new PagedResult<>(
                    List.of(),
                    pagedCommunities.page(),
                    pagedCommunities.size(),
                    pagedCommunities.totalElements(),
                    pagedCommunities.totalPages(),
                    pagedCommunities.hasNext()
            );
        }

        List<UUID> communityIds = communities.stream().map(Community::getId).toList();
        Map<UUID, Long> memberCounts = communityMemberRepository.countActiveMembersByCommunityIds(communityIds);
        Map<UUID, CommunityRole> userRoles = currentUserId == null
                ? Map.of()
                : communityMemberRepository.findActiveByCommunityIdsAndUserId(communityIds, currentUserId).stream()
                        .collect(Collectors.toMap(CommunityMember::getCommunityId, CommunityMember::getRole));

        List<CommunityResult> results = communities.stream()
                .map(community -> CommunityResult.from(
                        community,
                        memberCounts.getOrDefault(community.getId(), 0L),
                        userRoles.get(community.getId())
                ))
                .toList();

        return new PagedResult<>(
                results,
                pagedCommunities.page(),
                pagedCommunities.size(),
                pagedCommunities.totalElements(),
                pagedCommunities.totalPages(),
                pagedCommunities.hasNext()
        );
    }
}

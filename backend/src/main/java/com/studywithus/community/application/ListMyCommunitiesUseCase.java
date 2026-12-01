package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.shared.domain.PagedResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ListMyCommunitiesUseCase {

    private final CommunityRepository communityRepository;
    private final CommunityMemberRepository communityMemberRepository;

    @Transactional(readOnly = true)
    public PagedResult<CommunityResult> execute(String search, int page, int size, UUID currentUserId) {
        if (currentUserId == null) {
            return PagedResult.of(List.of(), Math.max(0, page), Math.max(1, size), 0);
        }
        PagedResult<Community> pagedCommunities = communityRepository.findCommunities(
                search,
                null,
                null,
                "JOINED",
                "RECENT",
                currentUserId,
                page,
                size
        );
        return CommunityListingSupport.enrich(pagedCommunities, currentUserId, communityMemberRepository);
    }
}

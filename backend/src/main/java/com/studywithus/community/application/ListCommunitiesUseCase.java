package com.studywithus.community.application;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityMemberRepository;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.shared.domain.PagedResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ListCommunitiesUseCase {

    private final CommunityRepository communityRepository;
    private final CommunityMemberRepository communityMemberRepository;

    @Transactional(readOnly = true)
    public PagedResult<CommunityResult> execute(
            String search,
            CommunityVisibility visibility,
            String rankingType,
            String membership,
            String sort,
            int page,
            int size,
            UUID currentUserId
    ) {
        PagedResult<Community> pagedCommunities = communityRepository.findCommunities(
                search,
                visibility,
                rankingType,
                membership,
                sort,
                currentUserId,
                page,
                size
        );
        return CommunityListingSupport.enrich(pagedCommunities, currentUserId, communityMemberRepository);
    }
}

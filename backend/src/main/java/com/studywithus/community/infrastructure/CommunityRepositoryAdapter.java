package com.studywithus.community.infrastructure;

import com.studywithus.community.domain.Community;
import com.studywithus.community.domain.CommunityRepository;
import com.studywithus.community.domain.CommunityVisibility;
import com.studywithus.community.domain.MemberStatus;
import com.studywithus.shared.domain.PagedResult;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class CommunityRepositoryAdapter implements CommunityRepository {

    private final SpringDataCommunityRepository springDataCommunityRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @Override
    public Community save(Community community) {
        CommunityJpaEntity entity = CommunityJpaEntity.fromDomain(community);
        return springDataCommunityRepository.save(entity).toDomain();
    }

    @Override
    public Optional<Community> findById(UUID id) {
        return springDataCommunityRepository.findById(id).map(CommunityJpaEntity::toDomain);
    }

    @Override
    public boolean existsByNameIgnoreCase(String name) {
        return springDataCommunityRepository.existsByNameIgnoreCaseAndDeletedAtIsNull(name);
    }

    @Override
    public boolean existsByNameIgnoreCaseAndIdNot(String name, UUID excludeId) {
        return springDataCommunityRepository.existsByNameIgnoreCaseAndIdNotAndDeletedAtIsNull(name, excludeId);
    }

    @Override
    public PagedResult<Community> findPublicCommunities(String search, int page, int size) {
        return findCommunities(search, CommunityVisibility.PUBLIC, null, null, "RECENT", null, page, size);
    }

    @Override
    public PagedResult<Community> findCommunities(
            String search,
            CommunityVisibility visibility,
            String rankingType,
            String membership,
            String sort,
            UUID currentUserId,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, size);

        String normalizedMembership = normalizeUpper(membership);
        if ("JOINED".equals(normalizedMembership) && currentUserId == null) {
            return PagedResult.of(List.of(), safePage, safeSize, 0);
        }

        CriteriaBuilder cb = entityManager.getCriteriaBuilder();

        CriteriaQuery<Long> countQuery = cb.createQuery(Long.class);
        Root<CommunityJpaEntity> countRoot = countQuery.from(CommunityJpaEntity.class);
        countQuery.select(cb.count(countRoot));
        countQuery.where(buildPredicates(
                cb, countQuery, countRoot, search, visibility, rankingType, normalizedMembership, currentUserId
        ).toArray(Predicate[]::new));

        long totalElements = entityManager.createQuery(countQuery).getSingleResult();
        if (totalElements == 0) {
            return PagedResult.of(List.of(), safePage, safeSize, 0);
        }

        CriteriaQuery<CommunityJpaEntity> dataQuery = cb.createQuery(CommunityJpaEntity.class);
        Root<CommunityJpaEntity> dataRoot = dataQuery.from(CommunityJpaEntity.class);
        dataQuery.select(dataRoot);
        dataQuery.where(buildPredicates(
                cb, dataQuery, dataRoot, search, visibility, rankingType, normalizedMembership, currentUserId
        ).toArray(Predicate[]::new));
        dataQuery.orderBy(buildOrderBy(cb, dataQuery, dataRoot, sort));

        List<Community> content = entityManager.createQuery(dataQuery)
                .setFirstResult(safePage * safeSize)
                .setMaxResults(safeSize)
                .getResultList()
                .stream()
                .map(CommunityJpaEntity::toDomain)
                .toList();

        return PagedResult.of(content, safePage, safeSize, totalElements);
    }

    private List<Predicate> buildPredicates(
            CriteriaBuilder cb,
            CriteriaQuery<?> query,
            Root<CommunityJpaEntity> root,
            String search,
            CommunityVisibility visibility,
            String rankingType,
            String normalizedMembership,
            UUID currentUserId
    ) {
        List<Predicate> predicates = new ArrayList<>();
        predicates.add(cb.isNull(root.get("deletedAt")));

        if (visibility != null) {
            predicates.add(cb.equal(root.get("visibility"), visibility));
        }

        String normalizedRankingType = normalizeUpper(rankingType);
        if (normalizedRankingType != null) {
            predicates.add(cb.equal(root.get("rankingType"), normalizedRankingType));
        }

        if (search != null && !search.isBlank()) {
            String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            predicates.add(cb.or(
                    cb.like(cb.lower(root.get("name")), pattern),
                    cb.like(cb.lower(root.get("description")), pattern)
            ));
        }

        if (currentUserId != null && ("JOINED".equals(normalizedMembership) || "NOT_JOINED".equals(normalizedMembership))) {
            Subquery<Long> membershipSubquery = query.subquery(Long.class);
            Root<CommunityMemberJpaEntity> cmRoot = membershipSubquery.from(CommunityMemberJpaEntity.class);
            membershipSubquery.select(cb.literal(1L));
            membershipSubquery.where(
                    cb.equal(cmRoot.get("id").get("communityId"), root.get("id")),
                    cb.equal(cmRoot.get("id").get("userId"), currentUserId),
                    cb.equal(cmRoot.get("status"), MemberStatus.ACTIVE)
            );
            Predicate isMember = cb.exists(membershipSubquery);
            predicates.add("JOINED".equals(normalizedMembership) ? isMember : cb.not(isMember));
        }

        return predicates;
    }

    private List<Order> buildOrderBy(
            CriteriaBuilder cb,
            CriteriaQuery<?> query,
            Root<CommunityJpaEntity> root,
            String sort
    ) {
        String normalizedSort = normalizeUpper(sort);
        if ("MOST_MEMBERS".equals(normalizedSort)) {
            Subquery<Long> memberCountSubquery = query.subquery(Long.class);
            Root<CommunityMemberJpaEntity> cmRoot = memberCountSubquery.from(CommunityMemberJpaEntity.class);
            memberCountSubquery.select(cb.count(cmRoot));
            memberCountSubquery.where(
                    cb.equal(cmRoot.get("id").get("communityId"), root.get("id")),
                    cb.equal(cmRoot.get("status"), MemberStatus.ACTIVE)
            );
            return List.of(cb.desc(memberCountSubquery), cb.desc(root.get("createdAt")));
        }
        if ("NAME_ASC".equals(normalizedSort)) {
            return List.of(cb.asc(cb.lower(root.get("name"))));
        }
        return List.of(cb.desc(root.get("createdAt")));
    }

    private static String normalizeUpper(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim().toUpperCase(Locale.ROOT);
    }

    @Override
    public java.util.List<Community> findAllById(Iterable<UUID> ids) {
        return springDataCommunityRepository.findAllById(ids)
                .stream()
                .map(CommunityJpaEntity::toDomain)
                .toList();
    }

    @Override
    public long countByOwnerId(UUID ownerId) {
        return springDataCommunityRepository.countByOwnerIdAndDeletedAtIsNull(ownerId);
    }
}

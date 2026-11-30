package com.studywithus.notification.application;

import com.studywithus.notification.domain.InAppNotification;
import com.studywithus.notification.domain.NotificationRepository;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.PagedResult;
import com.studywithus.social.domain.CommentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ListNotificationsUseCase implements UseCase<ListNotificationsQuery, PagedResult<NotificationResult>> {

    private final NotificationRepository notificationRepository;
    private final CommentRepository commentRepository;

    @Autowired
    public ListNotificationsUseCase(
            NotificationRepository notificationRepository,
            @Autowired(required = false) CommentRepository commentRepository
    ) {
        this.notificationRepository = notificationRepository;
        this.commentRepository = commentRepository;
    }

    public ListNotificationsUseCase(NotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResult<NotificationResult> execute(ListNotificationsQuery query) {
        PagedResult<InAppNotification> paged = notificationRepository.findByUserId(
                query.userId(),
                query.unreadOnly(),
                query.page(),
                query.size()
        );

        Set<UUID> commentIds = paged.content().stream()
                .filter(n -> "COMMENT".equals(n.getReferenceType()) && n.getReferenceId() != null)
                .map(InAppNotification::getReferenceId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        Map<UUID, UUID> commentToCheckinMap = (commentRepository != null && !commentIds.isEmpty())
                ? commentRepository.findCheckinIdsByCommentIds(commentIds)
                : Collections.emptyMap();

        List<NotificationResult> results = paged.content().stream()
                .map(n -> NotificationResult.fromDomain(n, resolveCheckinId(n, commentToCheckinMap)))
                .toList();

        return PagedResult.of(
                results,
                paged.page(),
                paged.size(),
                paged.totalElements()
        );
    }

    private UUID resolveCheckinId(InAppNotification notification, Map<UUID, UUID> commentToCheckinMap) {
        if ("CHECKIN".equals(notification.getReferenceType())) {
            return notification.getReferenceId();
        }
        if ("COMMENT".equals(notification.getReferenceType()) && notification.getReferenceId() != null) {
            return commentToCheckinMap.get(notification.getReferenceId());
        }
        return null;
    }
}

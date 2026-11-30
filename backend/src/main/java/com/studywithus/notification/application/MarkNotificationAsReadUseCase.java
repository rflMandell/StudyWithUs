package com.studywithus.notification.application;

import com.studywithus.notification.domain.InAppNotification;
import com.studywithus.notification.domain.NotificationRepository;
import com.studywithus.shared.application.UseCase;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.social.domain.CommentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class MarkNotificationAsReadUseCase implements UseCase<MarkNotificationAsReadCommand, NotificationResult> {

    private final NotificationRepository notificationRepository;
    private final CommentRepository commentRepository;

    @Autowired
    public MarkNotificationAsReadUseCase(
            NotificationRepository notificationRepository,
            @Autowired(required = false) CommentRepository commentRepository
    ) {
        this.notificationRepository = notificationRepository;
        this.commentRepository = commentRepository;
    }

    public MarkNotificationAsReadUseCase(NotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Override
    @Transactional
    public NotificationResult execute(MarkNotificationAsReadCommand command) {
        InAppNotification notification = notificationRepository.findById(command.notificationId())
                .orElseThrow(() -> new DomainException(HttpStatus.NOT_FOUND, "NOTIFICATION_NOT_FOUND", "Notificação não encontrada"));

        if (!notification.getUserId().equals(command.userId())) {
            throw new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Você não tem permissão para alterar esta notificação");
        }

        notification.markAsRead();
        InAppNotification saved = notificationRepository.save(notification);

        UUID checkinId = resolveCheckinId(saved);
        return NotificationResult.fromDomain(saved, checkinId);
    }

    private UUID resolveCheckinId(InAppNotification notification) {
        if ("CHECKIN".equals(notification.getReferenceType())) {
            return notification.getReferenceId();
        }
        if ("COMMENT".equals(notification.getReferenceType())
                && notification.getReferenceId() != null
                && commentRepository != null) {
            return commentRepository.findCheckinIdsByCommentIds(List.of(notification.getReferenceId()))
                    .get(notification.getReferenceId());
        }
        return null;
    }
}

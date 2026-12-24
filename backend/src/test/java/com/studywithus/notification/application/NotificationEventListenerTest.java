package com.studywithus.notification.application;

import com.studywithus.checkin.domain.Checkin;
import com.studywithus.checkin.domain.CheckinLikedEvent;
import com.studywithus.checkin.domain.CheckinRepository;
import com.studywithus.community.domain.CommunityJoinRequestReviewedEvent;
import com.studywithus.community.domain.CommunityJoinRequestStatus;
import com.studywithus.gamification.domain.BadgeGrantedEvent;
import com.studywithus.gamification.domain.ChallengeCompletedEvent;
import com.studywithus.gamification.domain.StreakAtRiskEvent;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.league.domain.LeagueDivision;
import com.studywithus.league.domain.LeagueDivisionChangedEvent;
import com.studywithus.league.domain.LeagueOutcome;
import com.studywithus.notification.domain.NotificationRepository;
import com.studywithus.notification.domain.NotificationType;
import com.studywithus.social.domain.Comment;
import com.studywithus.social.domain.CommentCreatedEvent;
import com.studywithus.social.domain.CommentLikedEvent;
import com.studywithus.social.domain.CommentRepository;
import com.studywithus.social.domain.FollowRequestAcceptedEvent;
import com.studywithus.social.domain.FollowRequestCreatedEvent;
import com.studywithus.social.domain.UserFollowedEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationEventListenerTest {

    @Mock
    private CreateInAppNotificationUseCase createInAppNotificationUseCase;

    @Mock
    private CheckinRepository checkinRepository;

    @Mock
    private CommentRepository commentRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private NotificationRepository notificationRepository;

    @InjectMocks
    private NotificationEventListener listener;

    private UUID checkinAuthorId;
    private UUID commentAuthorId;
    private UUID checkinId;

    @BeforeEach
    void setUp() {
        checkinAuthorId = UUID.randomUUID();
        commentAuthorId = UUID.randomUUID();
        checkinId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Creates notification for check-in author when another user comments")
    void shouldCreateNotificationOnCommentCreated() {
        Checkin checkin = Checkin.builder()
                .id(checkinId)
                .userId(checkinAuthorId)
                .build();

        User commentAuthor = User.builder()
                .id(commentAuthorId)
                .username("joaosilva")
                .build();

        when(checkinRepository.findById(checkinId)).thenReturn(Optional.of(checkin));
        when(userRepository.findById(commentAuthorId)).thenReturn(Optional.of(commentAuthor));

        CommentCreatedEvent event = new CommentCreatedEvent(
                UUID.randomUUID(),
                checkinId,
                commentAuthorId,
                UUID.randomUUID()
        );

        listener.onCommentCreated(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());

        CreateNotificationCommand command = captor.getValue();
        assertThat(command.userId()).isEqualTo(checkinAuthorId);
        assertThat(command.type()).isEqualTo(NotificationType.NEW_COMMENT);
        assertThat(command.body()).contains("joaosilva");
    }

    @Test
    @DisplayName("Does not create notification when author comments on their own check-in")
    void shouldIgnoreCommentOnOwnCheckin() {
        Checkin checkin = Checkin.builder()
                .id(checkinId)
                .userId(checkinAuthorId)
                .build();

        when(checkinRepository.findById(checkinId)).thenReturn(Optional.of(checkin));

        CommentCreatedEvent event = new CommentCreatedEvent(
                UUID.randomUUID(),
                checkinId,
                checkinAuthorId, // same as checkin author
                UUID.randomUUID()
        );

        listener.onCommentCreated(event);

        verify(createInAppNotificationUseCase, never()).execute(any());
    }

    @Test
    @DisplayName("Creates notification when badge is granted")
    void shouldCreateNotificationOnBadgeGranted() {
        BadgeGrantedEvent event = new BadgeGrantedEvent(
                checkinAuthorId,
                UUID.randomUUID(),
                "7 Dias Seguidos",
                null
        );

        listener.onBadgeGranted(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());

        assertThat(captor.getValue().userId()).isEqualTo(checkinAuthorId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.BADGE_GRANTED);
        assertThat(captor.getValue().body()).contains("7 Dias Seguidos");
    }

    @Test
    @DisplayName("Creates notification when challenge is completed")
    void shouldCreateNotificationOnChallengeCompleted() {
        ChallengeCompletedEvent event = new ChallengeCompletedEvent(
                UUID.randomUUID(),
                checkinAuthorId,
                UUID.randomUUID(),
                Instant.now()
        );

        listener.onChallengeCompleted(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());

        assertThat(captor.getValue().userId()).isEqualTo(checkinAuthorId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.CHALLENGE_COMPLETED);
    }

    @Test
    @DisplayName("Creates notification when community join request is approved")
    void shouldCreateNotificationOnJoinRequestApproved() {
        CommunityJoinRequestReviewedEvent event = new CommunityJoinRequestReviewedEvent(
                UUID.randomUUID(),
                UUID.randomUUID(),
                checkinAuthorId,
                UUID.randomUUID(),
                CommunityJoinRequestStatus.APPROVED
        );

        listener.onCommunityJoinRequestReviewed(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());

        assertThat(captor.getValue().userId()).isEqualTo(checkinAuthorId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.JOIN_REQUEST_APPROVED);
    }

    @Test
    @DisplayName("Creates notifications for both parent comment author and checkin author on comment reply")
    void shouldNotifyCommentAndCheckinAuthorsOnReply() {
        UUID parentCommentId = UUID.randomUUID();
        UUID parentAuthorId = UUID.randomUUID();
        UUID replyAuthorId = UUID.randomUUID();

        Checkin checkin = Checkin.builder()
                .id(checkinId)
                .userId(checkinAuthorId)
                .build();
        Comment parentComment = Comment.builder()
                .id(parentCommentId)
                .checkinId(checkinId)
                .authorId(parentAuthorId)
                .content("Comentário original")
                .build();
        User replyAuthor = User.builder()
                .id(replyAuthorId)
                .username("mariasilva")
                .build();

        when(checkinRepository.findById(checkinId)).thenReturn(Optional.of(checkin));
        when(commentRepository.findById(parentCommentId)).thenReturn(Optional.of(parentComment));
        when(userRepository.findById(replyAuthorId)).thenReturn(Optional.of(replyAuthor));

        CommentCreatedEvent event = new CommentCreatedEvent(
                UUID.randomUUID(),
                checkinId,
                parentCommentId,
                replyAuthorId,
                UUID.randomUUID()
        );

        listener.onCommentCreated(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase, times(2)).execute(captor.capture());

        List<CreateNotificationCommand> commands = captor.getAllValues();
        assertThat(commands).anyMatch(c ->
                c.userId().equals(parentAuthorId) && c.type() == NotificationType.COMMENT_REPLY && c.body().contains("mariasilva"));
        assertThat(commands).anyMatch(c ->
                c.userId().equals(checkinAuthorId) && c.type() == NotificationType.NEW_COMMENT && c.body().contains("mariasilva"));
    }

    @Test
    @DisplayName("Creates notification for checkin owner when another user likes checkin")
    void shouldNotifyOnCheckinLiked() {
        UUID likerId = UUID.randomUUID();
        User liker = User.builder().id(likerId).username("lucas").build();
        when(userRepository.findById(likerId)).thenReturn(Optional.of(liker));

        listener.onCheckinLiked(new CheckinLikedEvent(checkinId, checkinAuthorId, likerId, UUID.randomUUID()));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(checkinAuthorId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.CHECKIN_LIKED);
        assertThat(captor.getValue().body()).contains("lucas");
    }

    @Test
    @DisplayName("Does not notify when user likes own checkin or comment")
    void shouldIgnoreSelfLike() {
        listener.onCheckinLiked(new CheckinLikedEvent(checkinId, checkinAuthorId, checkinAuthorId, UUID.randomUUID()));
        listener.onCommentLiked(new CommentLikedEvent(UUID.randomUUID(), checkinId, commentAuthorId, commentAuthorId, UUID.randomUUID()));

        verify(createInAppNotificationUseCase, never()).execute(any());
    }

    @Test
    @DisplayName("Creates notification for comment owner when another user likes comment")
    void shouldNotifyOnCommentLiked() {
        UUID commentId = UUID.randomUUID();
        UUID likerId = UUID.randomUUID();
        User liker = User.builder().id(likerId).username("ana").build();
        when(userRepository.findById(likerId)).thenReturn(Optional.of(liker));

        listener.onCommentLiked(new CommentLikedEvent(commentId, checkinId, commentAuthorId, likerId, UUID.randomUUID()));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(commentAuthorId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.COMMENT_LIKED);
        assertThat(captor.getValue().body()).contains("ana");
    }

    @Test
    @DisplayName("Creates NEW_FOLLOWER notification on UserFollowedEvent")
    void shouldNotifyOnUserFollowed() {
        UUID followerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(followerId)).thenReturn(Optional.of(User.builder().id(followerId).username("carla").build()));

        listener.onUserFollowed(new UserFollowedEvent(followerId, targetId, Instant.now()));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(targetId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.NEW_FOLLOWER);
        assertThat(captor.getValue().referenceType()).isEqualTo("USER");
        assertThat(captor.getValue().referenceId()).isEqualTo(followerId);
        assertThat(captor.getValue().body()).contains("carla");
    }

    @Test
    @DisplayName("Creates FOLLOW_REQUEST notification on FollowRequestCreatedEvent")
    void shouldNotifyOnFollowRequestCreated() {
        UUID requestId = UUID.randomUUID();
        UUID requesterId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(requesterId)).thenReturn(Optional.of(User.builder().id(requesterId).username("pedro").build()));

        listener.onFollowRequestCreated(new FollowRequestCreatedEvent(requestId, requesterId, targetId, Instant.now()));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(targetId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.FOLLOW_REQUEST);
        assertThat(captor.getValue().referenceType()).isEqualTo("FOLLOW_REQUEST");
        assertThat(captor.getValue().referenceId()).isEqualTo(requestId);
    }

    @Test
    @DisplayName("Creates FOLLOW_REQUEST_ACCEPTED notification on FollowRequestAcceptedEvent")
    void shouldNotifyOnFollowRequestAccepted() {
        UUID requestId = UUID.randomUUID();
        UUID requesterId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(targetId)).thenReturn(Optional.of(User.builder().id(targetId).username("julia").build()));

        listener.onFollowRequestAccepted(new FollowRequestAcceptedEvent(requestId, requesterId, targetId, Instant.now()));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(requesterId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.FOLLOW_REQUEST_ACCEPTED);
        assertThat(captor.getValue().referenceType()).isEqualTo("USER");
        assertThat(captor.getValue().referenceId()).isEqualTo(targetId);
    }

    @Test
    @DisplayName("Creates LEAGUE_PROMOTED and LEAGUE_RELEGATED notifications on league division change")
    void shouldNotifyOnLeagueDivisionChanged() {
        UUID userId = UUID.randomUUID();
        UUID seasonId = UUID.randomUUID();

        listener.onLeagueDivisionChanged(new LeagueDivisionChangedEvent(
                userId, seasonId, "2026-W52", LeagueDivision.SILVER, LeagueDivision.GOLD,
                LeagueOutcome.PROMOTED, 2, Instant.now()
        ));
        listener.onLeagueDivisionChanged(new LeagueDivisionChangedEvent(
                userId, seasonId, "2026-W52", LeagueDivision.GOLD, LeagueDivision.SILVER,
                LeagueOutcome.RELEGATED, 28, Instant.now()
        ));

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase, times(2)).execute(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(CreateNotificationCommand::type)
                .containsExactly(NotificationType.LEAGUE_PROMOTED, NotificationType.LEAGUE_RELEGATED);
    }

    @Test
    @DisplayName("Creates STREAK_RISK notification once per day and deduplicates repeats")
    void shouldNotifyOnStreakAtRiskAndDeduplicate() {
        UUID userId = UUID.randomUUID();
        StreakAtRiskEvent event = new StreakAtRiskEvent(userId, 12, LocalDate.now().minusDays(1), Instant.now());

        when(notificationRepository.existsByUserIdAndTypeAndCreatedAtAfter(any(), any(), any()))
                .thenReturn(false)
                .thenReturn(true);

        listener.onStreakAtRisk(event);
        listener.onStreakAtRisk(event);

        ArgumentCaptor<CreateNotificationCommand> captor = ArgumentCaptor.forClass(CreateNotificationCommand.class);
        verify(createInAppNotificationUseCase, times(1)).execute(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo(userId);
        assertThat(captor.getValue().type()).isEqualTo(NotificationType.STREAK_RISK);
        assertThat(captor.getValue().body()).contains("12");
    }
}

package com.studywithus.identity.infrastructure;

import com.studywithus.identity.domain.GlobalRole;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 30)
    private String username;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "avatar_url", columnDefinition = "TEXT")
    private String avatarUrl;

    @Column(name = "banner_url", columnDefinition = "TEXT")
    private String bannerUrl;

    @Column(length = 150)
    private String institution;

    @Column(length = 150)
    private String course;

    @Column(name = "study_goal", length = 255)
    private String studyGoal;

    @Column(length = 500)
    private String bio;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "global_role", nullable = false, length = 20)
    @Builder.Default
    private GlobalRole globalRole = GlobalRole.USER;

    @Column(name = "is_private", nullable = false)
    @Builder.Default
    private boolean isPrivate = false;

    @Column(name = "privacy_updated_at")
    private Instant privacyUpdatedAt;

    @Column(name = "deactivated_at")
    private Instant deactivatedAt;

    @Column(name = "lifetime_points", nullable = false)
    private long lifetimePoints;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    public User toDomain() {
        return User.builder()
                .id(id)
                .username(username)
                .name(name)
                .email(email)
                .birthDate(birthDate)
                .avatarUrl(avatarUrl)
                .bannerUrl(bannerUrl)
                .institution(institution)
                .course(course)
                .studyGoal(studyGoal)
                .bio(bio)
                .status(status)
                .globalRole(globalRole != null ? globalRole : GlobalRole.USER)
                .isPrivate(isPrivate)
                .privacyUpdatedAt(privacyUpdatedAt)
                .deactivatedAt(deactivatedAt)
                .lifetimePoints(lifetimePoints)
                .createdAt(createdAt)
                .updatedAt(updatedAt)
                .deletedAt(deletedAt)
                .build();
    }

    public static UserJpaEntity fromDomain(User user) {
        return UserJpaEntity.builder()
                .id(user.getId())
                .username(user.getUsername())
                .name(user.getName())
                .email(user.getEmail())
                .birthDate(user.getBirthDate())
                .avatarUrl(user.getAvatarUrl())
                .bannerUrl(user.getBannerUrl())
                .institution(user.getInstitution())
                .course(user.getCourse())
                .studyGoal(user.getStudyGoal())
                .bio(user.getBio())
                .status(user.getStatus())
                .globalRole(user.getEffectiveGlobalRole())
                .isPrivate(user.isPrivate())
                .privacyUpdatedAt(user.getPrivacyUpdatedAt())
                .deactivatedAt(user.getDeactivatedAt())
                .lifetimePoints(user.getLifetimePoints())
                .createdAt(user.getCreatedAt() != null ? user.getCreatedAt() : Instant.now())
                .updatedAt(user.getUpdatedAt() != null ? user.getUpdatedAt() : Instant.now())
                .deletedAt(user.getDeletedAt())
                .build();
    }
}

package com.studywithus.identity.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {
    private UUID id;
    private String username;
    private String name;
    private String email;
    private LocalDate birthDate;
    private String avatarUrl;
    private String bannerUrl;
    private String institution;
    private String course;
    private String studyGoal;
    private String bio;
    private UserStatus status;
    @Builder.Default
    private GlobalRole globalRole = GlobalRole.USER;
    @Builder.Default
    private boolean isPrivate = false;
    private Instant privacyUpdatedAt;
    private Instant deactivatedAt;
    private long lifetimePoints;
    private Instant createdAt;
    private Instant updatedAt;
    private Instant deletedAt;

    public boolean isActive() {
        return status == UserStatus.ACTIVE && deletedAt == null;
    }

    public boolean isDeactivated() {
        return status == UserStatus.DEACTIVATED && deletedAt == null;
    }

    public GlobalRole getEffectiveGlobalRole() {
        return globalRole != null ? globalRole : GlobalRole.USER;
    }

    public void updateProfile(
            String name,
            String bio,
            String institution,
            String course,
            String studyGoal,
            LocalDate birthDate
    ) {
        if (name != null && !name.isBlank()) {
            this.name = name.trim();
        }
        if (bio != null) {
            this.bio = bio.trim();
        }
        if (institution != null) {
            this.institution = institution.trim();
        }
        if (course != null) {
            this.course = course.trim();
        }
        if (studyGoal != null) {
            this.studyGoal = studyGoal.trim();
        }
        if (birthDate != null) {
            this.birthDate = birthDate;
        }
        this.updatedAt = Instant.now();
    }
}

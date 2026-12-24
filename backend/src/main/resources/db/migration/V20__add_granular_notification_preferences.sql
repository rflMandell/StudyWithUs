-- Phase 1 (Mobile Support): Granular push notification preferences for likes and follows.
ALTER TABLE notification_preferences
    ADD COLUMN IF NOT EXISTS likes_enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE notification_preferences
    ADD COLUMN IF NOT EXISTS follows_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Phase 1 (Mobile Support): Ensure device_tokens supports app_version, multi-device lookup, and user/token uniqueness.
CREATE TABLE IF NOT EXISTS device_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(500) NOT NULL,
    platform VARCHAR(20) NOT NULL,
    app_version VARCHAR(50),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE device_tokens
    ADD COLUMN IF NOT EXISTS app_version VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user_active ON device_tokens (user_id, active);
CREATE INDEX IF NOT EXISTS idx_device_tokens_token ON device_tokens (token);
CREATE UNIQUE INDEX IF NOT EXISTS uq_device_tokens_user_token ON device_tokens (user_id, token);

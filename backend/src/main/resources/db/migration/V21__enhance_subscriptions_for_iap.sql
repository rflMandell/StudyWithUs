-- Enhance subscriptions table for unified cross-platform IAP & RevenueCat synchronization

-- 1. Deduplicate any existing duplicate user_id rows, keeping the most recent one
DELETE FROM subscriptions s
USING (
    SELECT id
    FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                   PARTITION BY user_id
                   ORDER BY updated_at DESC, created_at DESC, id DESC
               ) AS rn
        FROM subscriptions
    ) ranked
    WHERE ranked.rn > 1
) dup
WHERE s.id = dup.id;

-- 2. Enforce at most one subscription record per user
ALTER TABLE subscriptions
    ADD CONSTRAINT uq_subscriptions_user_id UNIQUE (user_id);

-- 3. Add IAP & RevenueCat metadata columns
ALTER TABLE subscriptions
    ADD COLUMN product_id VARCHAR(150),
    ADD COLUMN entitlement_id VARCHAR(100),
    ADD COLUMN billing_period VARCHAR(30),
    ADD COLUMN will_renew BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN grace_period_expires_at TIMESTAMPTZ,
    ADD COLUMN environment VARCHAR(30),
    ADD COLUMN last_event_at TIMESTAMPTZ,
    ADD COLUMN management_url TEXT;

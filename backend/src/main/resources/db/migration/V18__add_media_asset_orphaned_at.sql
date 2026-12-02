ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS orphaned_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_media_assets_status_orphaned_at ON media_assets(status, orphaned_at);

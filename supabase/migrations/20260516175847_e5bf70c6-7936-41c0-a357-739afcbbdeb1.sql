ALTER TABLE public.archive_items
ADD COLUMN IF NOT EXISTS archive_visible boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_archive_items_device_visible
ON public.archive_items (device_id, archive_visible, created_at DESC);
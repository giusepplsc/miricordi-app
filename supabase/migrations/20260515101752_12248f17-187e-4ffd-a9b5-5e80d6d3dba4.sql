-- Tabella archive_items
CREATE TABLE public.archive_items (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id text NOT NULL,
  storage_path text NOT NULL,
  mime text NOT NULL,
  doc_type text NOT NULL DEFAULT 'other',
  title text NOT NULL,
  vendor text,
  purchase_date date,
  expires_at timestamptz,
  amount_cents integer,
  summary text,
  linked_reminder_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_archive_items_device_id ON public.archive_items(device_id);
CREATE INDEX idx_archive_items_created_at ON public.archive_items(created_at DESC);

ALTER TABLE public.archive_items ENABLE ROW LEVEL SECURITY;

-- Trigger updated_at (riusa funzione esistente set_updated_at)
CREATE TRIGGER set_archive_items_updated_at
BEFORE UPDATE ON public.archive_items
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- Bucket storage privato
INSERT INTO storage.buckets (id, name, public)
VALUES ('archive', 'archive', false)
ON CONFLICT (id) DO NOTHING;


CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
-- No policies = no client access. Only service role (server) can read.

INSERT INTO public.app_config (key, value) VALUES
  ('vapid_public_key', 'BK9e1vrZWmMord72S9-ErgB0jzAB33au2i3uRF7ZFBiMS-lGIxkvnZ8kxM2szn5UxuP4HDT4la9K1gVwswW5guM'),
  ('vapid_private_key', 'jTdtOIh6HmRf7SWEycd2vP3OhxBZLmnq0EsNaGXqTMY')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Invalidate all existing push subscriptions so clients re-subscribe with the new key
DELETE FROM public.push_subscriptions;

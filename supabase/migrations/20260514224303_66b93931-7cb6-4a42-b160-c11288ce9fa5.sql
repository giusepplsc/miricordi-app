CREATE TABLE IF NOT EXISTS public.onboarding_push_log (
  device_id TEXT NOT NULL,
  step INTEGER NOT NULL CHECK (step BETWEEN 1 AND 4),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, step)
);

ALTER TABLE public.onboarding_push_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_onboarding_push_log_device ON public.onboarding_push_log(device_id);
-- Tutte le tabelle sono accedute solo da server functions con service role.
-- Aggiungiamo policy esplicite "deny all" per anon/authenticated così
-- lo scanner vede policy presenti e l'intento è documentato.
-- Il service role bypassa RLS e continua a funzionare.

-- Helper: nega ogni operazione client-side
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'archive_items',
    'push_subscriptions',
    'user_profiles',
    'reminders_cloud',
    'notification_log',
    'onboarding_push_log',
    'app_config'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS "deny all select" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "deny all insert" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "deny all update" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "deny all delete" ON public.%I', t);

    EXECUTE format($p$
      CREATE POLICY "deny all select" ON public.%I
        FOR SELECT TO anon, authenticated USING (false)
    $p$, t);
    EXECUTE format($p$
      CREATE POLICY "deny all insert" ON public.%I
        FOR INSERT TO anon, authenticated WITH CHECK (false)
    $p$, t);
    EXECUTE format($p$
      CREATE POLICY "deny all update" ON public.%I
        FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false)
    $p$, t);
    EXECUTE format($p$
      CREATE POLICY "deny all delete" ON public.%I
        FOR DELETE TO anon, authenticated USING (false)
    $p$, t);
  END LOOP;
END $$;

-- Storage bucket "archive": tutti i file sono serviti tramite server functions
-- (src/routes/api/public/archive/file.ts) usando il service role.
-- Blocchiamo qualsiasi accesso diretto da anon/authenticated.
DROP POLICY IF EXISTS "archive deny select" ON storage.objects;
DROP POLICY IF EXISTS "archive deny insert" ON storage.objects;
DROP POLICY IF EXISTS "archive deny update" ON storage.objects;
DROP POLICY IF EXISTS "archive deny delete" ON storage.objects;

CREATE POLICY "archive deny select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'archive' AND false);

CREATE POLICY "archive deny insert" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'archive' AND false);

CREATE POLICY "archive deny update" ON storage.objects
  FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'archive' AND false)
  WITH CHECK (bucket_id = 'archive' AND false);

CREATE POLICY "archive deny delete" ON storage.objects
  FOR DELETE TO anon, authenticated
  USING (bucket_id = 'archive' AND false);

-- Fix: local reminder IDs are "r_<ts>_<rand>" (not UUID). Change columns to text so syncReminder upserts succeed.
ALTER TABLE public.reminders_cloud ALTER COLUMN id DROP DEFAULT;
ALTER TABLE public.reminders_cloud ALTER COLUMN id TYPE text USING id::text;

ALTER TABLE public.notification_log ALTER COLUMN reminder_id TYPE text USING reminder_id::text;

-- Schedule the push dispatcher every minute
SELECT cron.unschedule('miricordi-push-dispatch') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'miricordi-push-dispatch');

SELECT cron.schedule(
  'miricordi-push-dispatch',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://mindful-reminders-ios.lovable.app/api/public/push/dispatch',
    headers := '{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdlaWpzdndjd3Jwam1va2plYmJoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NjkyMjUsImV4cCI6MjA5NDI0NTIyNX0.wBALn96piZomia8Bn3oUqCMtI2rULhUUfrOcoWkDbK4"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

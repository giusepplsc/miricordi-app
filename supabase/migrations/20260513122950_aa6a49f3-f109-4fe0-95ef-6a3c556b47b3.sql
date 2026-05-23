
-- Extensions
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- push_subscriptions
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_device_id_idx on public.push_subscriptions(device_id);
alter table public.push_subscriptions enable row level security;
create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- reminders_cloud
create table public.reminders_cloud (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  title text not null,
  category text,
  date date,
  "time" text,
  notify_offset_min integer not null default 0,
  repeat text not null default 'Mai',
  repeat_days integer[],
  note text,
  tz text not null default 'UTC',
  next_fire_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reminders_cloud_device_id_idx on public.reminders_cloud(device_id);
create index reminders_cloud_next_fire_at_idx on public.reminders_cloud(next_fire_at) where next_fire_at is not null;
alter table public.reminders_cloud enable row level security;
create trigger reminders_cloud_set_updated_at
  before update on public.reminders_cloud
  for each row execute function public.set_updated_at();

-- notification_log
create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  reminder_id uuid,
  endpoint text,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);
create index notification_log_created_at_idx on public.notification_log(created_at desc);
alter table public.notification_log enable row level security;

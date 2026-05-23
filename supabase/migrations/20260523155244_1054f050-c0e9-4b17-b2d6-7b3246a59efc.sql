create table public.engagement_log (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  nudge_id text not null,
  status text not null,
  sent_at timestamptz not null default now()
);

create index engagement_log_device_sent_idx
  on public.engagement_log (device_id, sent_at desc);

alter table public.engagement_log enable row level security;

create policy "deny all select" on public.engagement_log
  for select to anon, authenticated using (false);
create policy "deny all insert" on public.engagement_log
  for insert to anon, authenticated with check (false);
create policy "deny all update" on public.engagement_log
  for update to anon, authenticated using (false) with check (false);
create policy "deny all delete" on public.engagement_log
  for delete to anon, authenticated using (false);
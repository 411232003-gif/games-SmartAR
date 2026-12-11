-- 0002_open_rooms.sql — room registry for serverless (Realtime) matchmaking.
-- Host upserts its room here; clients list/find rooms from this table.
-- Stale rows self-clean: list queries filter by updated_at freshness.

create table if not exists public.open_rooms (
  code text primary key,
  mode text not null default '4v4',
  priv boolean not null default false,
  phase text not null default 'lobby',
  clients int not null default 1,
  max_clients int not null default 10,
  host_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_open_rooms_fresh
  on public.open_rooms (priv, phase, updated_at desc);

alter table public.open_rooms enable row level security;

-- Room codes are non-sensitive; anyone may list/write/clean them.
create policy "open_rooms_select" on public.open_rooms for select using (true);
create policy "open_rooms_insert" on public.open_rooms for insert with check (true);
create policy "open_rooms_update" on public.open_rooms for update using (true);
create policy "open_rooms_delete" on public.open_rooms for delete using (true);

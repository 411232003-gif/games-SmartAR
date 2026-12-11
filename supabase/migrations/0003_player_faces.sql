-- 0003: player_faces — face embeddings for "Face ID" targeting
-- 128-dim embedding (~1KB, NOT a photo — cannot be reversed into an image).
-- Enrolled once per player; read by match participants to identify bodies.

create table if not exists public.player_faces (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  embedding float8[] not null,
  samples int not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.player_faces enable row level security;

-- everyone may read embeddings (needed to identify opponents in-match)
create policy "faces_read" on public.player_faces for select using (true);
-- only the owner may enroll/update their own embedding
create policy "faces_write_own" on public.player_faces
  for all using (auth.uid() = player_id) with check (auth.uid() = player_id);

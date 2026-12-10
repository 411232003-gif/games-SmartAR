-- ============================================================
-- KASATGAS — initial schema
-- Run via: supabase db push  OR paste into Supabase SQL Editor
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- player_stats ----------
create table if not exists public.player_stats (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  level int not null default 1,
  xp int not null default 0 check (xp >= 0),
  coins int not null default 0 check (coins >= 0),
  wins int not null default 0,
  matches_played int not null default 0,
  kills int not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- weapons (catalog, read-only for clients) ----------
create table if not exists public.weapons (
  id text primary key,
  name text not null,
  category text not null check (category in ('assault_rifle','submachine_gun','shotgun','sniper_rifle','pistol','melee')),
  rarity text not null default 'common',
  damage int not null,
  pellets int not null default 1,
  rpm int not null,
  accuracy numeric(3,2) not null,
  range_meters numeric(6,1) not null,
  reload_ms int not null,
  magazine int not null,
  reserve_ammo int not null default 0,
  description text not null default '',
  unlocked_by_default boolean not null default false,
  unlock_cost int,
  unlock_level int,
  created_at timestamptz not null default now()
);

create table if not exists public.weapon_skins (
  id uuid primary key default gen_random_uuid(),
  weapon_id text not null references public.weapons (id) on delete cascade,
  name text not null,
  rarity text not null default 'common',
  image_url text,
  created_at timestamptz not null default now()
);

-- ---------- player_loadouts ----------
create table if not exists public.player_loadouts (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  primary_weapon text not null references public.weapons (id),
  secondary_weapon text not null references public.weapons (id),
  melee_weapon text not null references public.weapons (id),
  utility_item text,
  updated_at timestamptz not null default now()
);

-- ---------- game_items (catalog) ----------
create table if not exists public.game_items (
  id text primary key,
  name text not null,
  category text not null check (category in ('ammo','medkit','armor','utility','skin','special')),
  rarity text not null default 'common',
  description text not null default '',
  effect jsonb,
  stackable boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.player_inventory (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null references public.game_items (id),
  quantity int not null default 1 check (quantity > 0),
  equipped boolean not null default false,
  created_at timestamptz not null default now(),
  unique (player_id, item_id)
);
create index if not exists idx_inventory_player on public.player_inventory (player_id);

-- ---------- matches ----------
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  mode text not null check (mode in ('1v1','2v2','4v4','training')),
  room_code text,
  status text not null default 'finished',
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_matches_created on public.matches (created_at desc);

create table if not exists public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid references public.profiles (id) on delete set null,
  player_name text not null,
  team text,
  loadout jsonb,
  primary key (match_id, player_name)
);

create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid references public.profiles (id) on delete set null,
  player_name text not null,
  placement int,
  kills int not null default 0,
  damage_dealt int not null default 0,
  survival_ms bigint not null default 0,
  xp_gained int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_results_player on public.match_results (player_id);

-- ---------- friendships ----------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at timestamptz not null default now(),
  unique (user_id, friend_id),
  check (user_id <> friend_id)
);

-- ---------- player_settings ----------
create table if not exists public.player_settings (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- AI conversations ----------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'AI Navigator',
  created_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user','model')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_msg_conv on public.ai_messages (conversation_id, created_at);

-- ---------- arena definitions ----------
create table if not exists public.arena_zones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete set null,
  name text not null,
  center_lat double precision,
  center_lng double precision,
  radius_m numeric(7,1) not null default 120,
  created_at timestamptz not null default now()
);

create table if not exists public.arena_markers (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.arena_zones (id) on delete cascade,
  kind text not null check (kind in ('loot','spawn','boundary')),
  code text not null unique,
  item_id text references public.game_items (id),
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

-- ---------- auto-create profile + stats on signup ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.player_stats (player_id, coins)
  values (new.id, 500)
  on conflict (player_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- updated_at helper ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger trg_stats_touch before update on public.player_stats
  for each row execute function public.touch_updated_at();
create trigger trg_loadout_touch before update on public.player_loadouts
  for each row execute function public.touch_updated_at();
create trigger trg_settings_touch before update on public.player_settings
  for each row execute function public.touch_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles enable row level security;
alter table public.player_stats enable row level security;
alter table public.weapons enable row level security;
alter table public.weapon_skins enable row level security;
alter table public.player_loadouts enable row level security;
alter table public.game_items enable row level security;
alter table public.player_inventory enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_results enable row level security;
alter table public.friendships enable row level security;
alter table public.player_settings enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.arena_zones enable row level security;
alter table public.arena_markers enable row level security;

-- profiles: anyone can read usernames, only owner writes
create policy "profiles_read" on public.profiles for select using (true);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

-- stats: readable by all (leaderboard), NOT writable by clients —
-- only the service role (game server) mutates stats.
create policy "stats_read" on public.player_stats for select using (true);

-- catalogs: read-only
create policy "weapons_read" on public.weapons for select using (true);
create policy "skins_read" on public.weapon_skins for select using (true);
create policy "items_read" on public.game_items for select using (true);

-- loadout: owner only
create policy "loadout_all_own" on public.player_loadouts
  for all using (auth.uid() = player_id) with check (auth.uid() = player_id);

-- inventory: owner only; clients can update quantity/equipped but the
-- check constraint still blocks quantity < 1
create policy "inventory_all_own" on public.player_inventory
  for all using (auth.uid() = player_id) with check (auth.uid() = player_id);

-- matches: world-readable, service-role writable only
create policy "matches_read" on public.matches for select using (true);
create policy "match_players_read" on public.match_players for select using (true);
create policy "match_results_read" on public.match_results for select using (true);

-- friendships: participants only
create policy "friends_select" on public.friendships
  for select using (auth.uid() in (user_id, friend_id));
create policy "friends_insert" on public.friendships
  for insert with check (auth.uid() = user_id);
create policy "friends_update" on public.friendships
  for update using (auth.uid() in (user_id, friend_id));
create policy "friends_delete" on public.friendships
  for delete using (auth.uid() = user_id);

-- settings: owner only
create policy "settings_all_own" on public.player_settings
  for all using (auth.uid() = player_id) with check (auth.uid() = player_id);

-- ai conversations/messages: owner only
create policy "ai_conv_all_own" on public.ai_conversations
  for all using (auth.uid() = player_id) with check (auth.uid() = player_id);
create policy "ai_msg_own" on public.ai_messages
  for all using (
    exists (select 1 from public.ai_conversations c
            where c.id = conversation_id and c.player_id = auth.uid())
  ) with check (
    exists (select 1 from public.ai_conversations c
            where c.id = conversation_id and c.player_id = auth.uid())
  );

-- arenas: read all, owner writes
create policy "arena_zones_read" on public.arena_zones for select using (true);
create policy "arena_zones_owner" on public.arena_zones
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "arena_markers_read" on public.arena_markers for select using (true);
create policy "arena_markers_owner" on public.arena_markers
  for all using (
    exists (select 1 from public.arena_zones z
            where z.id = zone_id and z.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.arena_zones z
            where z.id = zone_id and z.owner_id = auth.uid())
  );
-- ============================================================
-- KASATGAS — seed data (mirrors packages/shared/src/data/*)
-- Idempotent: safe to re-run.
-- ============================================================

insert into public.weapons
  (id, name, category, rarity, damage, pellets, rpm, accuracy, range_meters, reload_ms, magazine, reserve_ammo, description, unlocked_by_default, unlock_cost, unlock_level)
values
  ('vortex-ar01','Vortex AR-01','assault_rifle','common',24,1,540,0.72,45,2100,30,90,'Rifle serbu serbaguna dengan recoil stabil.',true,null,null),
  ('ranger-ar77','Ranger AR-77','assault_rifle','rare',30,1,460,0.78,55,2300,24,72,'AR berdamage tinggi dengan laju tembak lebih pelan.',false,1200,5),
  ('phantom-smg07','Phantom SMG-07','submachine_gun','uncommon',15,1,880,0.60,22,1600,36,144,'SMG laju-tembak ekstrem untuk jarak dekat.',true,null,null),
  ('titan-shotgun','Titan Shotgun','shotgun','uncommon',11,8,70,0.55,12,2900,6,24,'Sebaran 8 pellet mematikan dalam radius dekat.',true,null,null),
  ('shadow-sniper','Shadow Sniper','sniper_rifle','epic',92,1,42,0.94,80,3400,5,20,'Eliminasi presisi jarak jauh.',false,2500,10),
  ('nova-pistol','Nova Pistol','pistol','common',22,1,330,0.68,25,1200,12,48,'Sidearm ringan dan cepat.',true,null,null),
  ('viper-p9','Viper P9','pistol','rare',28,1,300,0.74,30,1300,10,40,'Pistol kaliber besar, akurasi tinggi.',false,800,3),
  ('pulse-blade','Pulse Blade','melee','rare',55,1,80,1.00,2.5,0,0,0,'Pedang energi untuk finisher jarak sangat dekat.',true,null,null)
on conflict (id) do update set
  damage = excluded.damage, rpm = excluded.rpm, accuracy = excluded.accuracy,
  range_meters = excluded.range_meters, magazine = excluded.magazine;

insert into public.game_items (id, name, category, rarity, description, effect, stackable)
values
  ('medkit-s','Field Medkit','medkit','common','Memulihkan 35 HP.','{"healHp":35}',true),
  ('medkit-l','Trauma Kit','medkit','rare','Memulihkan 75 HP.','{"healHp":75}',true),
  ('armor-plate','Armor Plate','armor','uncommon','Menambah 50 armor (maks 100).','{"addArmor":50}',true),
  ('ammo-box','Ammo Cache','ammo','common','Isi ulang 60 peluru cadangan.','{"ammoAmount":60}',true),
  ('scan-pulse','Scan Pulse','utility','epic','Menampilkan arah musuh terdekat di radar 8 detik.',null,true)
on conflict (id) do update set effect = excluded.effect;

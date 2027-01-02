// PostgreSQL schema, for Supabase and for the in-app database (PGlite). See docs/technical/data-model.md.
export const schema = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  display_name text not null,
  notify_practice boolean not null default true,
  notify_game boolean not null default true,
  notify_events boolean not null default true,
  created_at timestamptz not null default now()
);
-- Kept apart from users, because pages load whole users rows.
create table if not exists user_password (
  user_id uuid primary key references users on delete cascade,
  hash text not null,
  changed_at timestamptz not null default now()
);
create table if not exists session (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists session_by_user on session (user_id);
create table if not exists signup_code (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  note text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references users on delete set null,
  revoked_at timestamptz
);
create table if not exists password_link (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists auth_attempt (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('sign_in_email','sign_in_ip','signup_ip','join_ip')),
  key text not null,
  at timestamptz not null default now()
);
create index if not exists auth_attempt_lookup on auth_attempt (kind, key, at);
create table if not exists client (
  id uuid primary key default gen_random_uuid(),
  name text not null
);
create table if not exists client_owner (
  client_id uuid not null references client,
  user_id uuid not null references users,
  primary key (client_id, user_id)
);
create table if not exists team (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references client,
  name text not null,
  sport text not null default 'hockey',
  time_zone text not null,
  join_code text unique,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
-- What was deleted and by whom. No links, because the team's rows are gone.
create table if not exists team_deletion (
  team_id uuid primary key,
  client_id uuid not null,
  name text not null,
  deleted_by uuid not null,
  deleted_at timestamptz not null default now()
);
create table if not exists team_logo (
  team_id uuid primary key references team,
  version uuid not null default gen_random_uuid(),
  type text not null check (type in ('image/png','image/jpeg','image/webp')),
  data bytea not null
);
create table if not exists season (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  name text not null,
  starts_on date not null,
  ends_on date not null
);
create table if not exists membership (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  user_id uuid not null references users,
  roles text[] not null,
  status text not null check (status in ('pending','active','removed')),
  request_note text,
  unique (team_id, user_id)
);
create table if not exists player (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  first_name text not null,
  last_name text not null,
  preferred_name text,
  shoots text check (shoots in ('L','R'))
);
create table if not exists membership_player (
  membership_id uuid not null references membership on delete cascade,
  player_id uuid not null references player,
  relationship text not null check (relationship in ('self','parent')),
  primary key (membership_id, player_id)
);
create table if not exists roster_entry (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references season,
  player_id uuid not null references player,
  jersey_number int,
  position text not null check (position in ('C','LW','RW','D','G')),
  active boolean not null default true,
  active_from timestamptz not null default now(),
  active_to timestamptz,
  unique (season_id, player_id)
);
create unique index if not exists roster_number on roster_entry (season_id, jersey_number) where active;
create table if not exists invite (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  email text not null,
  roles text[] not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);
-- When it was emailed. Empty if the link was only shown to copy.
alter table invite add column if not exists emailed_at timestamptz;
-- Players a person is linked to when they accept, such as a parent's children from a roster spreadsheet.
create table if not exists invite_player (
  invite_id uuid not null references invite on delete cascade,
  player_id uuid not null references player,
  relationship text not null check (relationship in ('self','parent')),
  primary key (invite_id, player_id)
);
-- Parents and Players see only their own players' stats.
alter table team add column if not exists own_stats_only boolean not null default false;
create table if not exists stat_visibility (
  team_id uuid not null references team,
  stat_key text not null,
  visible boolean not null,
  primary key (team_id, stat_key)
);
create table if not exists opponent (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  name text not null,
  aliases text[] not null default '{}'
);
create table if not exists calendar_source (
  team_id uuid primary key references team,
  url text not null,
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_error text
);
create table if not exists event (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  season_id uuid not null references season,
  type text not null check (type in ('game','practice','team_event','gym','other')),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text not null default '',
  notes text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  source text not null default 'manual',
  external_uid text,
  edited_fields text[] not null default '{}',
  needs_review boolean not null default false,
  unique (team_id, source, external_uid)
);
create table if not exists attendance (
  event_id uuid not null references event on delete cascade,
  player_id uuid not null references player,
  answer text check (answer in ('yes','no','maybe')),
  note text not null default '',
  answered_by uuid references users,
  actual text check (actual in ('attended','absent')),
  corrected_by uuid references users,
  primary key (event_id, player_id)
);
create table if not exists game (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references event,
  team_id uuid not null references team,
  opponent_id uuid not null references opponent,
  home_away text not null default 'home' check (home_away in ('home','away')),
  stage text not null default 'scheduled' check (stage in ('scheduled','live','ended','locked')),
  lineup jsonb,
  shootout_winner text check (shootout_winner in ('us','them')),
  started_at timestamptz,
  ended_at timestamptz,
  locked_at timestamptz,
  locked_by uuid references users
);
create table if not exists tracker_assignment (
  game_id uuid not null references game on delete cascade,
  stat text not null check (stat in ('goals','shots','faceoffs')),
  user_id uuid not null references users,
  primary key (game_id, stat)
);
create table if not exists game_event (
  id uuid primary key,
  game_id uuid not null references game,
  team_id uuid not null references team,
  type text not null,
  side text check (side in ('us','them')),
  strength text check (strength in ('full','powerplay','shorthanded')),
  players jsonb not null default '[]',
  details jsonb not null default '{}',
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  recorded_by uuid not null references users,
  period_override int,
  needs_details boolean not null default false,
  held boolean not null default false,
  version int not null default 1,
  voided_at timestamptz,
  voided_by uuid references users
);
create index if not exists game_event_game on game_event (game_id, occurred_at);
create table if not exists game_note (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references game,
  author_id uuid not null references users,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create table if not exists player_game_stats (
  game_id uuid not null references game,
  player_id uuid not null references player,
  stats jsonb not null,
  primary key (game_id, player_id)
);
-- Season totals brought in from a spreadsheet, added to what was tracked here.
create table if not exists imported_stats (
  season_id uuid not null references season,
  player_id uuid not null references player,
  stats jsonb not null,
  imported_by uuid not null references users,
  imported_at timestamptz not null default now(),
  primary key (season_id, player_id)
);
create table if not exists change_log (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references team,
  game_id uuid references game,
  user_id uuid not null references users,
  action text not null,
  reason text not null default '',
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- Supabase also offers public tables through its web API. Row level security with no policies shuts
-- that door. The app connects as the tables' owner, which is not affected.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and not rowsecurity loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
`;

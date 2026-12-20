-- Global leaderboard.
--
-- Players are anonymous Supabase auth users with a display name. Clients never touch
-- the tables directly: row level security is on, no policies exist, and all grants on
-- the tables are revoked. The three functions at the bottom are the whole public API.

create table public.players (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  track text not null check (char_length(track) between 1 and 64),
  mode text not null check (mode in ('soft', 'medium', 'hard')),
  difficulty text not null check (difficulty in ('relaxed', 'standard', 'tricky')),
  daily_date date,
  score integer not null check (score between 1 and 10000000),
  cells integer not null check (cells between 1 and 1000000),
  combo integer not null check (combo between 0 and 1000000),
  perfect integer not null check (perfect between 0 and 1000000),
  duration integer not null check (duration between 0 and 86400),
  -- Kept so every score can be checked by replaying it later.
  replay jsonb not null
);

create index runs_board_idx on public.runs (difficulty, daily_date, track, mode, score desc);
create index runs_player_idx on public.runs (player_id, created_at desc);

alter table public.players enable row level security;
alter table public.runs enable row level security;
revoke all on public.players, public.runs from anon, authenticated;

-- Sets or changes the caller's display name.
create function public.set_player_name(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 20 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  insert into public.players (id, name) values (auth.uid(), v_name)
  on conflict (id) do update set name = excluded.name;
end;
$$;

-- Saves one finished run for the caller and returns its id.
-- The checks reject impossible or abusive submissions. They do not prove a score is
-- honest: that needs the stored replay to be played back, which is a later step.
create function public.submit_run(
  p_track text,
  p_mode text,
  p_difficulty text,
  p_daily_date date,
  p_score integer,
  p_cells integer,
  p_combo integer,
  p_perfect integer,
  p_duration integer,
  p_replay jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player uuid := auth.uid();
  v_id uuid;
begin
  if v_player is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if not exists (select 1 from public.players where id = v_player) then
    raise exception 'choose a display name first' using errcode = '22023';
  end if;

  -- Every safe move scores at most 90 plus 15 per extra cell it opens, so 120 per
  -- cell (plus a little slack for the first moves) is a ceiling no honest run reaches.
  if p_score < 1 or p_cells < 1 or p_score > 120 * (p_cells + 3) then
    raise exception 'score does not match cells' using errcode = '22023';
  end if;
  if p_combo > p_cells + 3 or p_perfect > p_cells + 3 then
    raise exception 'combo does not match cells' using errcode = '22023';
  end if;

  -- The replay must describe this run: same board difficulty and track, and for a
  -- daily run the seed is the date written as digits (2026-12-21 becomes 20261221).
  if p_replay is null
    or jsonb_typeof(p_replay) is distinct from 'object'
    or jsonb_typeof(p_replay -> 'events') is distinct from 'array'
    or jsonb_typeof(p_replay -> 'seed') is distinct from 'number'
  then
    raise exception 'replay does not match the run' using errcode = '22023';
  end if;
  if jsonb_array_length(p_replay -> 'events') > 50000
    or octet_length(p_replay::text) > 2000000
    or p_replay ->> 'difficulty' is distinct from p_difficulty
    or p_replay ->> 'track' is distinct from p_track
    or (p_daily_date is not null and (p_replay ->> 'seed') is distinct from to_char(p_daily_date, 'YYYYMMDD'))
  then
    raise exception 'replay does not match the run' using errcode = '22023';
  end if;

  -- Rate limit: one run every 10 seconds and 500 a day per player.
  if exists (
    select 1 from public.runs
    where player_id = v_player and created_at > now() - interval '10 seconds'
  ) then
    raise exception 'too many submissions' using errcode = '54000';
  end if;
  if (
    select count(*) from public.runs
    where player_id = v_player and created_at > now() - interval '1 day'
  ) >= 500 then
    raise exception 'too many submissions' using errcode = '54000';
  end if;

  insert into public.runs
    (player_id, track, mode, difficulty, daily_date, score, cells, combo, perfect, duration, replay)
  values
    (v_player, p_track, p_mode, p_difficulty, p_daily_date, p_score, p_cells, p_combo, p_perfect,
     p_duration, p_replay)
  returning id into v_id;
  return v_id;
end;
$$;

-- One row per player: their best run on a board, highest score first.
-- A daily board is the date plus board difficulty (any beat mode, like the local bests).
-- Any other board is track plus beat mode plus board difficulty.
create function public.leaderboard(
  p_difficulty text,
  p_daily_date date default null,
  p_track text default null,
  p_mode text default null,
  p_limit integer default 50
)
returns table (
  rank bigint,
  name text,
  score integer,
  cells integer,
  combo integer,
  perfect integer,
  duration integer,
  track text,
  mode text,
  created_at timestamptz,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.player_id) r.*
    from public.runs r
    where r.difficulty = p_difficulty
      and (
        (p_daily_date is not null and r.daily_date = p_daily_date)
        or (p_daily_date is null and r.daily_date is null and r.track = p_track and r.mode = p_mode)
      )
    order by r.player_id, r.score desc, r.created_at
  )
  select
    row_number() over (order by b.score desc, b.created_at),
    p.name, b.score, b.cells, b.combo, b.perfect, b.duration, b.track, b.mode, b.created_at,
    b.player_id = auth.uid()
  from best b
  join public.players p on p.id = b.player_id
  order by 1
  limit least(greatest(p_limit, 1), 100);
$$;

-- Supabase grants new functions to anon and authenticated by default, so revoke those
-- explicitly (revoking from public alone leaves them in place) and grant back only
-- what each function needs.
revoke execute on function public.set_player_name(text) from public, anon, authenticated;
revoke execute on function public.submit_run(text, text, text, date, integer, integer, integer, integer, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.leaderboard(text, date, text, text, integer) from public, anon, authenticated;
grant execute on function public.set_player_name(text) to authenticated;
grant execute on function public.submit_run(text, text, text, date, integer, integer, integer, integer, integer, jsonb) to authenticated;
grant execute on function public.leaderboard(text, date, text, text, integer) to anon, authenticated;

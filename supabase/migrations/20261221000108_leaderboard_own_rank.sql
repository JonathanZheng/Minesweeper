-- With no page requested, return just the caller's best. Include the
-- leading rows in the same snapshot when the client requests a page.
create function public.leaderboard_with_me(
  p_difficulty text,
  p_daily_date date default null,
  p_track text default null,
  p_mode text default null,
  p_limit integer default 0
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
    where r.verification = 'verified' and r.difficulty = p_difficulty
      and (
        (p_daily_date is not null and r.daily_date = p_daily_date)
        or (p_daily_date is null and r.daily_date is null and r.track = p_track and r.mode = p_mode)
      )
    order by r.player_id, r.score desc, r.created_at, r.id
  ), ranked as (
    select
      row_number() over (order by b.score desc, b.created_at, b.player_id) as rank,
      p.name, b.score, b.cells, b.combo, b.perfect, b.duration, b.track, b.mode, b.created_at,
      b.player_id = auth.uid() as is_me
    from best b
    join public.players p on p.id = b.player_id
  )
  select * from ranked
  where rank <= least(greatest(p_limit, 0), 100) or is_me
  order by rank;
$$;

revoke execute on function public.leaderboard_with_me(text, date, text, text, integer) from public, anon, authenticated;
grant execute on function public.leaderboard_with_me(text, date, text, text, integer) to anon, authenticated;

-- Preserve the original endpoint and its limit for existing clients.
create or replace function public.leaderboard(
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
  select * from public.leaderboard_with_me(
    p_difficulty, p_daily_date, p_track, p_mode, greatest(p_limit, 1)
  )
  order by rank
  limit least(greatest(p_limit, 1), 100);
$$;

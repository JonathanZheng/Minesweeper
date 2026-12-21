-- Existing submissions enter the same queue as new ones.
alter table public.runs add column verification text not null default 'pending'
  check (verification in ('pending', 'verified', 'rejected'));

create index runs_pending_idx on public.runs (created_at, id) where verification = 'pending';
grant select, update (verification) on public.runs to service_role;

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
  with best as (
    select distinct on (r.player_id) r.*
    from public.runs r
    where r.verification = 'verified' and r.difficulty = p_difficulty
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

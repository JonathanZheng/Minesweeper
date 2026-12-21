-- Checks the leaderboard rules as a signed-in player and as a visitor.
-- Everything runs in one transaction that is rolled back, so it leaves no rows behind.
-- Any failed check raises an exception and stops the script.
-- Run it with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/leaderboard.sql

begin;

-- Helper that runs a statement and checks it fails with the expected SQLSTATE.
create function public._expect(p_sql text, p_state text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected % but the statement succeeded: %', p_state, p_sql;
exception when others then
  if sqlstate <> p_state then
    raise exception 'expected % but got % (%): %', p_state, sqlstate, sqlerrm, p_sql;
  end if;
end;
$$;
grant execute on function public._expect(text, text) to public;

insert into auth.users (id, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'authenticated', 'authenticated');

-- A replay that matches a standard run on the track "Test Track".
create function public._replay(p_seed bigint, p_difficulty text, p_track text) returns jsonb
language sql as $$
  select jsonb_build_object('seed', p_seed, 'difficulty', p_difficulty, 'track', p_track,
                            'mode', 'medium', 'events', '[]'::jsonb)
$$;
grant execute on function public._replay(bigint, text, text) to public;

-- Player A, signed in.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

-- A name is needed before a first submit.
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,public._replay(1,'standard','Test Track')) $q$, '22023');
-- Names are trimmed, limited to 20 characters and free of control characters.
select public._expect($q$ select public.set_player_name('   ') $q$, '22023');
select public._expect($q$ select public.set_player_name(repeat('x', 21)) $q$, '22023');
select public._expect($q$ select public.set_player_name(E'bad\nname') $q$, '22023');
select public.set_player_name('雪');
select public.set_player_name('Classic');
select public.set_player_name('Push It');
select public.set_player_name('Mis Hit');
select public.set_player_name('Pas Hit');
select public.set_player_name('Class Hole');
select public.set_player_name('Push.It');
select public.set_player_name('Grape');
select public._expect($q$ select public.set_player_name('NAZI') $q$, '22023');
select public._expect($q$ select public.set_player_name('FuCk42') $q$, '22023');
select public._expect($q$ select public.set_player_name('sh1t') $q$, '22023');
select public._expect($q$ select public.moderate_player_name(auth.uid(), 'Other') $q$, '42501');
reset role;
select public.moderate_player_name(auth.uid(), 'Player');
set local role authenticated;
select public.set_player_name('Classic');
reset role;
do $$
begin
  if (select name from public.players where id = auth.uid()) is distinct from 'Player' then
    raise exception 'saved name replaced owner rename';
  end if;
end;
$$;
select public.moderate_player_name(auth.uid(), null);
set local role authenticated;
select public.set_player_name('  Alex  ');

-- Impossible or mismatched runs are refused.
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100000,10,5,1,30,public._replay(1,'standard','Test Track')) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,50,1,30,public._replay(1,'standard','Test Track')) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,public._replay(1,'tricky','Test Track')) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,public._replay(1,'standard','Other')) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,'{"seed":1}'::jsonb) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,null) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','medium','standard','2026-12-21',100,10,5,1,30,public._replay(20261220,'standard','Test Track')) $q$, '22023');
select public._expect($q$ select public.submit_run('Test Track','insane','standard',null,100,10,5,1,30,public._replay(1,'standard','Test Track')) $q$, '23514');

-- A good run is accepted and a second one straight away is rate limited.
select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,public._replay(1,'standard','Test Track'));
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,200,10,5,1,30,public._replay(1,'standard','Test Track')) $q$, '54000');

-- Tables cannot be read or written directly, signed in or not.
select public._expect('select * from public.runs', '42501');
select public._expect('select * from public.players', '42501');
select public._expect($q$ insert into public.runs (player_id, track, mode, difficulty, score, cells, combo, perfect, duration, replay) values ('00000000-0000-0000-0000-00000000000a','t','soft','standard',1,1,0,0,0,'{}') $q$, '42501');

-- Back to the owner to move the first run out of the rate limit window.
reset role;
update public.runs set created_at = now() - interval '1 minute';
set local role authenticated;

-- A better run replaces the old one on the board, a worse one does not add a second row.
select public.submit_run('Test Track','medium','standard',null,300,20,8,2,60,public._replay(1,'standard','Test Track'));
reset role;
update public.runs set created_at = now() - interval '1 minute';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;
select public.set_player_name('Blair');
select public.submit_run('Test Track','medium','standard',null,500,30,9,3,90,public._replay(1,'standard','Test Track'));
select public._expect($q$ select public.submit_run('Test Track','hard','tricky',null,150,12,6,1,40,public._replay(1,'tricky','Test Track')) $q$, '54000');
reset role;
update public.runs set created_at = now() - interval '1 minute';
set local role authenticated;
select public.submit_run('Test Track','hard','standard','2026-12-21',150,12,6,1,40,public._replay(20261221,'standard','Test Track'));

select public._expect($q$ update public.runs set verification = 'verified' $q$, '42501');
reset role;
do $$
begin
  if exists (select from public.leaderboard('standard', null, 'Test Track', 'medium'))
    or exists (select from public.leaderboard('standard', '2026-12-21')) then
    raise exception 'pending scores visible';
  end if;
end;
$$;
set local role service_role;
update public.runs set verification = 'rejected' where track = 'Test Track' and score = 500;
reset role;
do $$
begin
  if exists (select from public.leaderboard('standard', null, 'Test Track', 'medium')) then
    raise exception 'rejected score visible';
  end if;
end;
$$;
update public.runs set verification = 'verified' where track = 'Test Track';

-- A visitor who is not signed in can read boards but cannot submit.
select set_config('request.jwt.claims', '', true);
set local role anon;
select public._expect($q$ select public.moderate_player_name(null, 'Other') $q$, '42501');
select public._expect($q$ select public.submit_run('Test Track','medium','standard',null,100,10,5,1,30,public._replay(1,'standard','Test Track')) $q$, '42501');
select public._expect($q$ select public.set_player_name('Eve') $q$, '42501');

do $$
declare
  v record;
  n integer;
begin
  select count(*) into n from public.leaderboard('standard', null, 'Test Track', 'medium');
  if n <> 2 then raise exception 'expected 2 rows (one per player), got %', n; end if;

  select * into v from public.leaderboard('standard', null, 'Test Track', 'medium') where rank = 1;
  if v.name <> 'Blair' or v.score <> 500 or v.is_me then
    raise exception 'rank 1 should be Blair with 500 and is_me false for a visitor, got %', v;
  end if;

  select * into v from public.leaderboard('standard', null, 'Test Track', 'medium') where rank = 2;
  if v.name <> 'Alex' or v.score <> 300 then
    raise exception 'rank 2 should be Alex with the better of their two runs (300), got %', v;
  end if;

  select count(*) into n from public.leaderboard('standard', '2026-12-21');
  if n <> 1 then raise exception 'expected 1 daily row, got %', n; end if;
  select count(*) into n from public.leaderboard('tricky', null, 'Test Track', 'medium');
  if n <> 0 then raise exception 'expected an empty tricky board, got %', n; end if;
  select count(*) into n from public.leaderboard('standard', null, 'Test Track', 'medium', 1);
  if n <> 1 then raise exception 'limit 1 should return 1 row, got %', n; end if;
end;
$$;

-- A signed in player sees which row is theirs.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$
declare v record;
begin
  select * into v from public.leaderboard('standard', null, 'Test Track', 'medium') where rank = 2;
  if not v.is_me then raise exception 'Alex should see their own row marked'; end if;
end;
$$;

reset role;
-- Only the 50 verified players should move Alex down the board.
-- The two higher scores must stay out of both the page and the rank.
insert into auth.users (id, aud, role)
select md5('rank-test-' || i)::uuid, 'authenticated', 'authenticated' from generate_series(1, 52) i;
insert into public.players (id, name)
select md5('rank-test-' || i)::uuid, 'Player ' || i from generate_series(1, 52) i;
insert into public.runs (player_id, track, mode, difficulty, score, cells, combo, perfect, duration, replay, verification)
select md5('rank-test-' || i)::uuid, 'Test Track', 'medium', 'standard', 400 + i, 10, 1, 1, 12,
  public._replay(i, 'standard', 'Test Track'),
  case i when 51 then 'pending' when 52 then 'rejected' else 'verified' end
from generate_series(1, 52) i;

set local role authenticated;
do $$
declare v record;
begin
  select * into strict v from public.leaderboard_with_me('standard', null, 'Test Track', 'medium');
  if v.rank <> 52 or v.score <> 300 or not v.is_me then raise exception 'wrong own run: %', v; end if;
  if (select count(*) from public.leaderboard_with_me('standard', null, 'Test Track', 'medium', 50)) <> 51
    or (select count(*) from public.leaderboard_with_me('standard', null, 'Test Track', 'medium', 100)) <> 52
    or (select count(*) from public.leaderboard('standard', null, 'Test Track', 'medium')) <> 50
    then raise exception 'incorrect page size or duplicate own rank'; end if;
  if exists (select from public.leaderboard_with_me('tricky', null, 'Test Track', 'medium'))
    then raise exception 'unexpected own run on another board'; end if;
end;
$$;
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
begin
  if exists (select from public.leaderboard_with_me('standard', null, 'Test Track', 'medium'))
    or (select count(*) from public.leaderboard_with_me('standard', null, 'Test Track', 'medium', 50)) <> 50
    or (select count(*) from public.leaderboard('standard', null, 'Test Track', 'medium')) <> 50
    then raise exception 'visitor should get only the requested page'; end if;
  if exists (select from public.leaderboard_with_me('standard', null, 'Test Track', 'medium', 100)
             where score in (451, 452) or is_me)
    then raise exception 'visitor saw an unverified score or an own row'; end if;
end;
$$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;
do $$
declare v record;
begin
  select * into strict v from public.leaderboard_with_me('standard', '2026-12-21');
  if v.rank <> 1 or v.score <> 150 or v.is_me is not true then
    raise exception 'wrong daily best for Blair: %', v;
  end if;
end;
$$;
reset role;
rollback;
select 'leaderboard checks passed' as result;

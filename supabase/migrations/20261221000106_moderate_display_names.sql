-- Keep an owner rename in place when the browser resends a saved name.
alter table public.players add column name_locked boolean not null default false;

create function public.blocked_player_name(p_name text)
returns boolean language sql immutable strict
set search_path = ''
as $$
  -- Preserve word boundaries. Match ambiguous terms only as whole words.
  select translate(lower(normalize(p_name, NFKC)), '013457@$!', 'oieastasi')
    ~ '(fuck|shit|bitch|asshole|dickhead|nigg(er|a)|faggot|heilhitler|whitepower|cunt|whore|\m(retard(ed)?|kike|nazi|rape)\M)'
$$;
revoke execute on function public.blocked_player_name(text) from public, anon, authenticated;

update public.players set name = 'Player' where public.blocked_player_name(name);

create or replace function public.set_player_name(p_name text)
returns void language plpgsql security definer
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
  if public.blocked_player_name(v_name) then
    raise exception 'blocked display name' using errcode = '22023';
  end if;
  insert into public.players (id, name) values (auth.uid(), v_name)
  on conflict (id) do update set name = excluded.name where not players.name_locked;
end;
$$;

-- Run as the database owner. Null releases the lock and keeps the current name.
create function public.moderate_player_name(p_player uuid, p_name text)
returns void language plpgsql security invoker
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
begin
  if char_length(v_name) not between 1 and 20 or v_name ~ '[[:cntrl:]]'
    or public.blocked_player_name(v_name) then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  update public.players set name = coalesce(v_name, name), name_locked = v_name is not null
  where id = p_player;
  if not found then
    raise exception 'unknown player' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.moderate_player_name(uuid, text) from public, anon, authenticated, service_role;

-- Run once in the Supabase SQL Editor. No game history or model data.
begin;
create schema vector_hunt;
revoke all on schema vector_hunt from public, anon, authenticated;
create table vector_hunt.players (
  player_id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  games_played integer not null default 0 check (games_played >= 0),
  highest_level integer not null default 0 check (highest_level >= 0),
  highest_score bigint not null default 0 check (highest_score >= 0)
);
alter table vector_hunt.players enable row level security;
revoke all on vector_hunt.players from public, anon, authenticated;

create function public.vh_top100()
returns table (username text, games_played integer, highest_level integer, highest_score bigint)
language sql stable security definer set search_path = '' as $$
  select p.username, p.games_played, p.highest_level, p.highest_score
  from vector_hunt.players p
  where p.games_played > 0
  order by p.highest_score desc, p.username asc
  limit 100;
$$;
revoke all on function public.vh_top100() from public, anon, authenticated;
grant execute on function public.vh_top100() to anon, authenticated;

-- Only a fingerprint and throttling timestamp. Replaced on the next run.
create unlogged table vector_hunt.guard (
 player_id uuid primary key references vector_hunt.players on delete cascade,
 fingerprint text not null,
 last_call timestamptz not null
);
alter table vector_hunt.guard enable row level security;
revoke all on vector_hunt.guard from public, anon, authenticated;

-- Called exclusively by the authenticated Edge Function, never the game.
create function public.vh_guard(p_user uuid,p_action text,p_old text,p_new text,
                                p_level integer,p_score bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_name text;
begin
 if p_action='start' then
  select split_part(email,'@',1) into v_name from auth.users
    where id=p_user and email_confirmed_at is not null
    and email ~ '^[a-z0-9_]{3,20}@players[.]vectorhunt[.]invalid$';
  if v_name is null then return false; end if;
  insert into vector_hunt.players(player_id,username) values(p_user,v_name)
    on conflict(player_id) do nothing;
  insert into vector_hunt.guard as guard values(p_user,p_new,clock_timestamp())
    on conflict(player_id) do update set fingerprint=excluded.fingerprint,last_call=excluded.last_call
    where guard.last_call < clock_timestamp()-interval '3 seconds';
  if not found then return false; end if;
  update vector_hunt.players set games_played=games_played+1,highest_level=greatest(highest_level,1)
    where player_id=p_user;
 elsif p_action='check' then
  update vector_hunt.guard set last_call=clock_timestamp()
    where player_id=p_user and fingerprint=p_old and last_call<clock_timestamp()-interval '200 milliseconds';
  return found;
 elsif p_action='advance' then
  update vector_hunt.guard set fingerprint=p_new where player_id=p_user and fingerprint=p_old;
  if not found then return false; end if;
  if p_level is not null then
   update vector_hunt.players set highest_level=greatest(highest_level,p_level),
    highest_score=greatest(highest_score,p_score) where player_id=p_user;
  end if;
 else return false;
 end if;
 return true;
end;
$$;
revoke all on function public.vh_guard(uuid,text,text,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.vh_guard(uuid,text,text,text,integer,bigint) to service_role;
commit;

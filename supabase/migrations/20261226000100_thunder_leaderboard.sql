-- Keep thunder_private outside Supabase's exposed schemas. Only the two
-- invoker functions at the bottom belong to the public Data API.
create schema thunder_private;
revoke all on schema thunder_private from public, anon, authenticated;
grant usage on schema thunder_private to anon, authenticated;

create table thunder_private.runs (
  player_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid not null,
  nickname text not null,
  score integer not null,
  wave integer not null,
  elapsed_ms integer not null,
  achieved_at timestamptz not null default statement_timestamp(),
  primary key (player_id, run_id)
);
alter table thunder_private.runs enable row level security;
revoke all on thunder_private.runs from public, anon, authenticated;
create index runs_by_date on thunder_private.runs (achieved_at);
create index runs_by_player on thunder_private.runs (player_id, achieved_at desc);

create function thunder_private.top_scores(p_period text)
returns table (nickname text, score integer, wave integer, achieved_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  since timestamptz;
begin
  case p_period
    when 'all' then since := '-infinity';
    when 'day' then since := date_trunc('day', statement_timestamp(), 'UTC');
    when 'week' then since := date_trunc('week', statement_timestamp(), 'UTC');
    else raise exception 'Unknown leaderboard period' using errcode = '22023';
  end case;

  -- Rank each player once, preferring the earliest submission on ties.
  return query
  select best.nickname, best.score, best.wave, best.achieved_at
  from (
    select distinct on (r.player_id) r.player_id, r.nickname, r.score, r.wave, r.achieved_at
    from thunder_private.runs r
    where r.achieved_at >= since
    order by r.player_id, r.score desc, r.achieved_at
  ) best
  order by best.score desc, best.achieved_at, best.player_id
  limit 10;
end;
$$;

create function thunder_private.submit_score(
  p_run_id uuid, p_nickname text, p_score integer, p_wave integer, p_elapsed_ms integer
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  player uuid := auth.uid();
  pilot text := btrim(p_nickname);
  previous thunder_private.runs%rowtype;
  spawn_ms integer;
  regular bigint;
  scouts bigint;
  bosses bigint;
  kills bigint;
begin
  if player is null then
    raise exception 'Sign in before submitting a score' using errcode = '42501';
  end if;
  if pilot is null or char_length(pilot) not between 1 and 16
     or pilot ~ '[^[:alnum:]㐀-䶿一-鿿 ._-]' then
    raise exception 'Invalid nickname' using errcode = '22023';
  end if;

  -- Keep these bounds in sync with updateSpawns and updateObjects in main.js.
  -- Allow rounding within 1 ms of a wave boundary. These are sanity checks,
  -- not proof of gameplay, because scores originate in the browser.
  if p_run_id is null or p_elapsed_ms is null or p_elapsed_ms < 450
     or p_wave is null or p_wave not between 1 + (p_elapsed_ms::bigint - 1) / 22000
                                          and 1 + (p_elapsed_ms::bigint + 1) / 22000
     or p_score is null or p_score < 80 or p_score % 4 <> 0
     or (p_elapsed_ms < 26000 and p_score % 8 <> 0) then
    raise exception 'Invalid game result' using errcode = '22023';
  end if;
  spawn_ms := greatest(340, 1080 - 55 * p_wave);
  regular := 1 + (p_elapsed_ms - 450) / spawn_ms;
  scouts := case when p_wave >= 3 then 1 + (p_elapsed_ms - 44000) / spawn_ms else 0 end;
  bosses := case when p_elapsed_ms >= 26000 then 1 + (p_elapsed_ms - 26000) / 38000 else 0 end;
  kills := regular + scouts + bosses;
  if p_score > regular * 320 + scouts * 80 + bosses * 1500 + 4 * kills * (kills - 1) then
    raise exception 'Score exceeds maximum for this duration' using errcode = '22023';
  end if;

  -- Serialize submissions from one player, including concurrent retries.
  perform pg_advisory_xact_lock(hashtextextended(player::text, 0));
  select * into previous from thunder_private.runs
  where player_id = player and run_id = p_run_id;
  if found then
    if (previous.nickname, previous.score, previous.wave, previous.elapsed_ms)
       <> (pilot, p_score, p_wave, p_elapsed_ms) then
      raise exception 'This run was already submitted' using errcode = '22023';
    end if;
    return true;
  end if;
  if exists (
    select 1 from thunder_private.runs
    where player_id = player and achieved_at > statement_timestamp() - interval '3 seconds'
  ) then
    raise exception 'Please wait before submitting another score.';
  end if;
  insert into thunder_private.runs (player_id, run_id, nickname, score, wave, elapsed_ms)
  values (player, p_run_id, pilot, p_score, p_wave, p_elapsed_ms);
  return true;
end;
$$;

create function public.thunder_top(p_period text)
returns table (nickname text, score integer, wave integer, achieved_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from thunder_private.top_scores(p_period) $$;

create function public.thunder_submit(
  p_run_id uuid, p_nickname text, p_score integer, p_wave integer, p_elapsed_ms integer
)
returns boolean
language sql security invoker set search_path = ''
as $$ select thunder_private.submit_score(p_run_id, p_nickname, p_score, p_wave, p_elapsed_ms) $$;

revoke execute on function thunder_private.top_scores(text), public.thunder_top(text),
  thunder_private.submit_score(uuid, text, integer, integer, integer),
  public.thunder_submit(uuid, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function thunder_private.top_scores(text), public.thunder_top(text)
  to anon, authenticated;
grant execute on function thunder_private.submit_score(uuid, text, integer, integer, integer),
  public.thunder_submit(uuid, text, integer, integer, integer)
  to authenticated;

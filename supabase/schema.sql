-- World leaderboard for Night Pharmacy 24/7, with server-side anti-cheat.
-- Run this whole file once in the Supabase SQL editor (Dashboard → SQL Editor → New query → Run).
-- It is safe to run again after an update.
--
-- How it works
--   The browser can no longer write to the scores table. It can only call three functions:
--     start_run()       when a run starts: the server notes the time.
--     checkpoint_run()  after every night: the server checks that the night really took
--                       as long as a night lasts, and that the money earned is physically possible.
--     submit_score()    at game over: final checks, then the score goes on the board.
--   Nobody can edit or delete scores through the API. Only you can, here in the dashboard.
--
-- Fair to great players
--   Limits are hard physical limits taken from the game rules (fastest possible customer flow,
--   maximum combo, rush hour, lucky cat, golden tip on every single customer), so no human score
--   can ever exceed them. Suspicious runs are never deleted: they are flagged and hidden until you
--   review them. To review:   select * from scores where flagged order by score desc;
--   To approve one:           update scores set flagged = false where id = <id>;

-- ---------------------------------------------------------------- game constants (keep in sync)
-- src/game/data.ts   nightSeconds = 70 + min(night, 12) * 4, rush hour makes a night 0.7x as long
-- src/game/session.ts GAP_SECONDS = 1.1, plus 0.27 s walk-in before a customer can be answered
-- src/game/customer.ts PAY: best case is a golden serve: 10 base + 3x tip = 40,
--   x2 rush x1.3 cat x4 combo x1.5 speed  =>  624 per customer at the very most.
create or replace function public.np_night_seconds(n int) returns numeric
language sql immutable as $$ select (70 + least(n, 12) * 4)::numeric $$;

create or replace function public.np_max_per_customer() returns numeric
language sql immutable as $$ select 624::numeric $$;

create or replace function public.np_min_cycle() returns numeric
language sql immutable as $$ select 1.3::numeric $$; -- seconds per customer, with a margin below 1.37

-- Most a perfect player could earn in one night / in a given number of real seconds.
create or replace function public.np_max_night(n int) returns numeric
language sql immutable as $$
  select (np_night_seconds(n) / np_min_cycle() + 2) * np_max_per_customer()
$$;

create or replace function public.np_max_seconds(s numeric) returns numeric
language sql immutable as $$
  select (greatest(s, 0) / np_min_cycle() + 2) * np_max_per_customer()
$$;

-- Sums over a range of nights (a, b], used when a night report got lost on a flaky connection.
create or replace function public.np_seconds_between(a int, b int) returns numeric
language sql immutable as $$ select coalesce(sum(np_night_seconds(n)), 0) from generate_series(a + 1, b) n $$;

create or replace function public.np_max_between(a int, b int) returns numeric
language sql immutable as $$ select coalesce(sum(np_max_night(n)), 0) from generate_series(a + 1, b) n $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.runs (
  id          uuid        primary key default gen_random_uuid(),
  client_id   text        not null check (char_length(client_id) between 8 and 64),
  ip_hash     text,
  started_at  timestamptz not null default now(),
  last_night  integer     not null default 0,
  last_score  integer     not null default 0,
  last_at     timestamptz not null default now(),
  submitted   boolean     not null default false,
  flags       text[]      not null default '{}'
);
create index if not exists runs_client_idx on public.runs (client_id, started_at desc);
create index if not exists runs_ip_idx on public.runs (ip_hash, started_at desc);

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  name        text        not null check (char_length(name) between 1 and 16),
  score       integer     not null check (score >= 0),
  night       integer     not null check (night between 0 and 1000),
  client_id   text        not null check (char_length(client_id) between 8 and 64),
  created_at  timestamptz not null default now()
);
alter table public.scores add column if not exists run_id     uuid references public.runs (id);
alter table public.scores add column if not exists duration_s integer;
alter table public.scores add column if not exists flagged    boolean not null default false;
alter table public.scores add column if not exists flags      text[]  not null default '{}';
alter table public.scores add column if not exists ip_hash    text;
alter table public.scores add column if not exists country    text check (country ~ '^[A-Z]{2}$');
-- The old fixed cap could, in theory, reject a legitimate record. Real limits now live in the functions.
alter table public.scores drop constraint if exists plausible_score;
create unique index if not exists scores_run_uidx on public.scores (run_id);
create index if not exists scores_week_idx on public.scores (created_at desc, score desc);
create index if not exists scores_score_idx on public.scores (score desc);
create index if not exists scores_country_idx on public.scores (country, score desc);

-- ---------------------------------------------------------------- access rules
alter table public.runs enable row level security;   -- no policies: the browser can't touch runs at all
alter table public.scores enable row level security;

drop policy if exists "anyone can submit" on public.scores;    -- direct writes are gone
drop policy if exists "scores are public" on public.scores;
create policy "scores are public" on public.scores for select using (not flagged);

revoke all on public.runs from anon, authenticated;
revoke all on public.scores from anon, authenticated;
grant select (id, name, score, night, client_id, created_at, country) on public.scores to anon, authenticated;
-- The backup job reads with the service_role key. Granted explicitly, in case the project was created
-- without "Grant API access to new tables automatically".
grant select on public.scores, public.runs to service_role;

-- ---------------------------------------------------------------- helpers
create or replace function public.np_ip_hash() returns text
language sql stable as $$
  select md5(coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), '')
             || 'night-pharmacy')
$$;

-- Country of the player, with no questions asked: the CDN in front of Supabase tells us the country of
-- the request's IP (only the two-letter code is kept, never the IP). If it doesn't, use the browser's
-- guess from its time zone.
create or replace function public.np_country(p_hint text) returns text
language plpgsql stable as $$
declare
  v text := upper(coalesce(current_setting('request.headers', true)::json ->> 'cf-ipcountry', ''));
begin
  if v ~ '^[A-Z]{2}$' and v not in ('XX', 'T1') then return v; end if;
  v := upper(coalesce(p_hint, ''));
  if v ~ '^[A-Z]{2}$' then return v; end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 1. start a run
create or replace function public.start_run(p_client text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ip text := np_ip_hash();
  v_id uuid;
begin
  if p_client is null or char_length(p_client) not between 8 and 64 then
    raise exception 'bad client';
  end if;
  -- Generous limits: a human starts at most a few runs a minute.
  if (select count(*) from runs where client_id = p_client and started_at > now() - interval '1 hour') >= 60
     or (select count(*) from runs where ip_hash = v_ip and started_at > now() - interval '1 hour') >= 200 then
    raise exception 'rate limited';
  end if;
  insert into runs (client_id, ip_hash) values (p_client, v_ip) returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- 2. after every night
create or replace function public.checkpoint_run(p_run uuid, p_night int, p_score int) returns void
language plpgsql security definer set search_path = public as $$
declare
  r runs%rowtype;
  v_elapsed numeric;
  v_flags text[] := '{}';
begin
  select * into r from runs where id = p_run for update;
  if not found or r.submitted then raise exception 'bad run'; end if;
  -- Normally p_night = last_night + 1; a report lost on a bad connection just means more nights at once.
  if p_night <= r.last_night or p_night > 1000 then raise exception 'bad night'; end if;

  v_elapsed := extract(epoch from now() - r.last_at);
  -- Nights can't be shorter than their clock (rush hour: 0.7x), minus 10% for network delays.
  if v_elapsed < np_seconds_between(r.last_night, p_night) * 0.7 * 0.9 then v_flags := array_append(v_flags, 'fast_night'); end if;
  if p_score < r.last_score then v_flags := array_append(v_flags, 'score_went_down'); end if;
  if p_score - r.last_score > least(np_max_between(r.last_night, p_night), np_max_seconds(v_elapsed)) then
    v_flags := array_append(v_flags, 'impossible_night');
  end if;

  update runs
     set last_night = p_night, last_score = p_score, last_at = now(), flags = flags || v_flags
   where id = p_run;
end $$;

-- ---------------------------------------------------------------- 3. game over
-- p_stats: {"decisions": int, "rt": [reaction times in ms], "untrusted": int, "webdriver": bool}
-- Returns {"status": "ok" | "review", "country": "RU" | null}.
drop function if exists public.submit_score(uuid, text, int, int, jsonb);
create or replace function public.submit_score(p_run uuid, p_name text, p_score int, p_night int, p_stats jsonb,
                                               p_country text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r runs%rowtype;
  v_elapsed numeric;
  v_total numeric;
  v_flags text[];
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  v_decisions int := coalesce((p_stats ->> 'decisions')::int, 0);
  v_n int;
  v_median numeric;
  v_sd numeric;
  v_country text := np_country(p_country);
begin
  -- The database was asleep or unreachable when this run started, so its clock never ran.
  -- Keep the score anyway, hidden until the owner reviews it.
  if p_run is null then
    if (select count(*) from scores where ip_hash = np_ip_hash() and created_at > now() - interval '15 seconds') > 0 then
      raise exception 'rate limited';
    end if;
    if char_length(v_name) not between 1 and 16 then v_name := 'anon'; end if;
    insert into scores (name, score, night, client_id, flagged, flags, ip_hash, country)
    values (v_name, greatest(p_score, 0), greatest(least(p_night, 1000), 0),
            left(coalesce(nullif(p_stats ->> 'client', ''), 'unknown-client'), 64), true, '{no_server_clock}', np_ip_hash(), v_country);
    return jsonb_build_object('status', 'review', 'country', v_country);
  end if;
  select * into r from runs where id = p_run for update;
  if not found or r.submitted then raise exception 'bad run'; end if;
  if char_length(v_name) not between 1 and 16 then v_name := 'anon'; end if;
  if p_night < r.last_night or p_night > 1000 then raise exception 'bad night'; end if;
  if (select count(*) from scores where ip_hash = r.ip_hash and created_at > now() - interval '15 seconds') > 0 then
    raise exception 'rate limited';
  end if;

  v_flags := r.flags;
  v_elapsed := extract(epoch from now() - r.last_at);
  v_total := extract(epoch from now() - r.started_at);

  -- Money in the last, unfinished night must fit in the time it actually lasted.
  if p_score < r.last_score then v_flags := array_append(v_flags, 'score_went_down'); end if;
  if p_score - r.last_score > least(np_max_between(r.last_night, greatest(p_night, r.last_night + 1)), np_max_seconds(v_elapsed)) then
    v_flags := array_append(v_flags, 'impossible_last_night');
  end if;
  -- Every dollar comes from a decision.
  if p_score > v_decisions * np_max_per_customer() then v_flags := array_append(v_flags, 'more_money_than_customers'); end if;
  if v_decisions > v_total / np_min_cycle() + 2 then v_flags := array_append(v_flags, 'too_many_customers'); end if;

  -- Bot signals. Humans need time to read papers and are never metronome-steady.
  select count(*), percentile_cont(0.5) within group (order by x), stddev_samp(x)
    into v_n, v_median, v_sd
    from (select (jsonb_array_elements_text(coalesce(p_stats -> 'rt', '[]'::jsonb)))::numeric as x) t;
  if v_n >= 20 and v_median < 350 then v_flags := array_append(v_flags, 'inhuman_speed'); end if;
  if v_n >= 20 and v_sd < 80 then v_flags := array_append(v_flags, 'robotic_timing'); end if;
  if coalesce((p_stats ->> 'untrusted')::int, 0) > 0 then v_flags := array_append(v_flags, 'synthetic_input'); end if;
  if coalesce((p_stats ->> 'webdriver')::boolean, false) then v_flags := array_append(v_flags, 'automation'); end if;

  insert into scores (name, score, night, client_id, run_id, duration_s, flagged, flags, ip_hash, country)
  values (v_name, greatest(p_score, 0), p_night, r.client_id, p_run, v_total::int,
          cardinality(v_flags) > 0, v_flags, r.ip_hash, v_country);
  update runs set submitted = true, flags = v_flags where id = p_run;
  return jsonb_build_object('status', case when cardinality(v_flags) > 0 then 'review' else 'ok' end,
                            'country', v_country);
end $$;

revoke all on function public.start_run(text) from public;
revoke all on function public.checkpoint_run(uuid, int, int) from public;
revoke all on function public.submit_score(uuid, text, int, int, jsonb, text) from public;
grant execute on function public.start_run(text) to anon, authenticated;
grant execute on function public.checkpoint_run(uuid, int, int) to anon, authenticated;
grant execute on function public.submit_score(uuid, text, int, int, jsonb, text) to anon, authenticated;

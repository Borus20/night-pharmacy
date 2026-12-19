-- World leaderboard for Night Pharmacy 24/7.
-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query).

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  name        text        not null check (char_length(name) between 1 and 16),
  score       integer     not null check (score >= 0),
  night       integer     not null check (night between 0 and 1000),
  client_id   text        not null check (char_length(client_id) between 8 and 64),
  created_at  timestamptz not null default now(),
  -- Cheap sanity check: nobody earns more than this per night, so obviously forged scores are rejected.
  constraint plausible_score check (score <= (night + 1) * 15000)
);

create index if not exists scores_week_idx on public.scores (created_at desc, score desc);
create index if not exists scores_score_idx on public.scores (score desc);

alter table public.scores enable row level security;

-- Anyone can read the board.
drop policy if exists "scores are public" on public.scores;
create policy "scores are public" on public.scores for select using (true);

-- Anyone can add a score; nobody can edit or delete through the API.
drop policy if exists "anyone can submit" on public.scores;
create policy "anyone can submit" on public.scores for insert with check (true);

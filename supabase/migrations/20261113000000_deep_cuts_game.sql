-- Games: AIESEC Deep Cuts (daily AIESEC-facts game).
--
-- Five prompts a day, the same for everyone. Each prompt has several right
-- answers; the less obvious the one you pick, the more it scores. The
-- prompts and their answers live in server code (lib/games/deep-cuts-prompts.ts)
-- and, like the other games, every pick is written by a server action with
-- the service role after checking it. Players can read only their own rows.

-- The day's five prompts, fixed the first time anyone plays that day so a
-- deploy that changes the prompt list can't change a puzzle mid-day.
create table public.deep_cuts_puzzles (
  puzzle_date date primary key,
  prompt_ids text[] not null
);
alter table public.deep_cuts_puzzles enable row level security; -- no policies: server only

create table public.deep_cuts_plays (
  user_id uuid not null references public.users(id) on delete cascade,
  puzzle_date date not null,
  -- The option picked for each prompt so far, in prompt order.
  picks text[] not null default '{}',
  score integer not null default 0 check (score >= 0),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, puzzle_date)
);
create index deep_cuts_plays_date_idx on public.deep_cuts_plays(puzzle_date);
alter table public.deep_cuts_plays enable row level security;
create policy deep_cuts_plays_select on public.deep_cuts_plays for select using (user_id = auth.uid());

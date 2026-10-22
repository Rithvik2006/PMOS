-- Games: AIESEC Runner leaderboard and AIESECdle (daily word game).
--
-- Every score and guess is written by server actions with the service role
-- after checking it, never by the browser directly: runner runs are timed
-- on the server (a run can't score faster than the game allows), and the
-- AIESECdle answer never leaves the server until the player has finished.
-- Players can read only their own rows; leaderboards are assembled on the
-- server (names only) and leave out anyone who opted out.

create table public.game_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  hide_from_leaderboards boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.game_settings enable row level security;
create policy game_settings_select on public.game_settings for select using (user_id = auth.uid());
create policy game_settings_insert on public.game_settings for insert with check (user_id = auth.uid());
create policy game_settings_update on public.game_settings for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- One row per run: started when the player starts, scored when it ends.
create table public.runner_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer check (score >= 0)
);
create index runner_runs_user_idx on public.runner_runs(user_id, started_at desc);
create index runner_runs_finished_idx on public.runner_runs(finished_at) where score is not null;
alter table public.runner_runs enable row level security;
create policy runner_runs_select on public.runner_runs for select using (user_id = auth.uid());

-- Best score per player since p_since (all time when null), earliest run
-- breaking ties. Service role only.
create or replace function public.runner_bests(p_since timestamptz)
returns table (user_id uuid, best integer, achieved_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select distinct on (r.user_id) r.user_id, r.score, r.finished_at
  from public.runner_runs r
  where r.score is not null and (p_since is null or r.finished_at >= p_since)
  order by r.user_id, r.score desc, r.finished_at asc;
$$;
revoke all on function public.runner_bests(timestamptz) from public, anon, authenticated;
grant execute on function public.runner_bests(timestamptz) to service_role;

-- ---- AIESECdle ----
create table public.aiesecdle_words (
  word text primary key check (word ~ '^[A-Z]{4,9}$'),
  last_used_on date
);
alter table public.aiesecdle_words enable row level security; -- no policies: server only

create table public.aiesecdle_puzzles (
  puzzle_date date primary key,
  word text not null references public.aiesecdle_words(word)
);
alter table public.aiesecdle_puzzles enable row level security; -- no policies: server only

create table public.aiesecdle_plays (
  user_id uuid not null references public.users(id) on delete cascade,
  puzzle_date date not null,
  guesses text[] not null default '{}',
  solved boolean not null default false,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, puzzle_date)
);
create index aiesecdle_plays_date_idx on public.aiesecdle_plays(puzzle_date);
alter table public.aiesecdle_plays enable row level security;
create policy aiesecdle_plays_select on public.aiesecdle_plays for select using (user_id = auth.uid());

-- The word for a day, picked the first time anyone plays it: a word never
-- used yet (or the longest-unused one once the list runs out), at random.
create or replace function public.aiesecdle_word_for(p_date date)
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_word text;
begin
  select word into v_word from public.aiesecdle_puzzles where puzzle_date = p_date;
  if v_word is not null then
    return v_word;
  end if;
  select word into v_word from public.aiesecdle_words
  order by last_used_on nulls first, random()
  limit 1;
  insert into public.aiesecdle_puzzles (puzzle_date, word) values (p_date, v_word)
  on conflict (puzzle_date) do nothing;
  select word into v_word from public.aiesecdle_puzzles where puzzle_date = p_date;
  update public.aiesecdle_words set last_used_on = p_date where word = v_word;
  return v_word;
end;
$$;
revoke all on function public.aiesecdle_word_for(date) from public, anon, authenticated;
grant execute on function public.aiesecdle_word_for(date) to service_role;

insert into public.aiesecdle_words (word) values
  -- AIESEC
  ('AIESEC'), ('GLOBAL'), ('IMPACT'), ('LEADER'), ('YOUTH'), ('PEACE'), ('VALUES'), ('EXCHANGE'),
  ('VOLUNTEER'), ('TALENT'), ('TEACHER'), ('INTERN'), ('MEMBER'), ('MANAGER'), ('SENIOR'), ('JUNIOR'),
  ('PRESIDENT'), ('CONGRESS'), ('SUMMIT'), ('SESSION'), ('AGENDA'), ('MEETING'), ('ALUMNI'), ('LEGACY'),
  ('MENTOR'), ('COACH'), ('GROWTH'), ('LEARN'), ('ENGAGE'), ('EMPATHY'), ('COURAGE'), ('VISION'),
  ('MISSION'), ('PURPOSE'), ('STRATEGY'), ('PLANNING'), ('BUDGET'), ('FINANCE'), ('MARKETING'), ('BRANDING'),
  ('PARTNER'), ('SPONSOR'), ('PITCH'), ('CLIENT'), ('PROJECT'), ('DELIVER'), ('RECRUIT'), ('INTERVIEW'),
  ('ONBOARD'), ('INDUCTION'), ('TRAINING'), ('FEEDBACK'), ('REWARD'), ('AUDIT'), ('REPORT'), ('TARGET'),
  ('ACHIEVE'), ('METRICS'), ('ANALYTICS'), ('DASHBOARD'), ('NETWORK'), ('CONNECT'), ('TOGETHER'), ('UNITY'),
  ('CHANGE'), ('CHALLENGE'), ('EXPLORE'), ('ADVENTURE'), ('DISCOVER'), ('PASSION'), ('KINDNESS'), ('RESPECT'),
  ('INTEGRITY'), ('ACTIVATE'), ('EMPOWER'), ('INSPIRE'), ('IGNITE'), ('CATALYST'), ('SOLUTION'), ('CITIZEN'),
  ('WALKER'), ('RUNNER'), ('HUSTLE'), ('ENERGY'), ('SPIRIT'), ('LEGEND'), ('FRIENDS'), ('ROOHAFZA'),
  -- Travel and exchange
  ('TRAVEL'), ('CULTURE'), ('PASSPORT'), ('AIRPORT'), ('FLIGHT'), ('LUGGAGE'), ('JOURNEY'), ('ABROAD'),
  ('COUNTRY'), ('NATIONS'), ('WORLD'), ('VISA'), ('HOSTEL'), ('GLOBE'), ('PLANET'), ('LANGUAGE'),
  ('BACKPACK'), ('TICKET'), ('BOARDING'), ('SUITCASE'), ('COMPASS'), ('EXPLORER'),
  -- Global goals
  ('CLIMATE'), ('EQUALITY'), ('EDUCATION'), ('HEALTH'), ('WATER'), ('HUNGER'), ('POVERTY'), ('JUSTICE'),
  ('OCEAN'), ('FOREST'), ('GOALS'),
  -- Bengaluru
  ('BENGALURU'), ('KARNATAKA'), ('INDIA'), ('COFFEE'), ('CHAI'), ('DOSA'), ('BIRYANI'), ('METRO'),
  ('TRAFFIC'), ('CUBBON'), ('LALBAGH'), ('GARDEN'), ('MONSOON'), ('NAMMA'), ('FILTER'), ('IDLI'),
  ('VADA'), ('MYSORE'), ('PALACE');

-- Games: Mafia (a live party game for 5 to 16 members).
--
-- One row per table. Someone opens a table, shares its code, and everyone
-- who joins is dealt a secret role. The whole game (who holds which role,
-- night picks, votes, chats) is kept in `state`, which must never reach a
-- browser as-is: the server builds a separate view for each player that
-- holds only what that player is allowed to know. So the table has no
-- policies; server actions read and write it with the service role after
-- checking who is asking.
create table public.mafia_games (
  code text primary key,
  host_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'ended')),
  state jsonb not null,
  -- Bumped on every change; a write only lands on the revision it read.
  rev integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mafia_games_updated_idx on public.mafia_games(updated_at);
alter table public.mafia_games enable row level security; -- no policies: server only

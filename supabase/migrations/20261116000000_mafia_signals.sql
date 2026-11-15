-- Mafia: the voice and video call at a table.
--
-- Players' browsers connect to each other directly; to find each other they
-- pass short setup messages ("signals") through the server. A signal waits
-- here until the player it is for next checks in, then it is deleted. Like
-- the tables themselves there are no policies: server code checks that both
-- sender and receiver sit at the table before writing or handing one over.
create table public.mafia_signals (
  id bigint generated always as identity primary key,
  code text not null references public.mafia_games(code) on delete cascade,
  from_id uuid not null references public.users(id) on delete cascade,
  to_id uuid not null references public.users(id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index mafia_signals_inbox_idx on public.mafia_signals(code, to_id);
alter table public.mafia_signals enable row level security; -- no policies: server only

-- Guest identities are separate from login accounts.
-- Member IDs stay the same, and member deletion still cascades to game rows.
create table public.game_players (
  id uuid primary key default gen_random_uuid(),
  member_id uuid unique references public.users(id) on delete cascade,
  display_name text,
  session_hash text unique,
  created_at timestamptz not null default now(),
  check (
    (member_id is not null and member_id = id and display_name is null and session_hash is null)
    or (member_id is null and display_name is not null and char_length(display_name) between 1 and 40
      and session_hash is not null and session_hash ~ '^[0-9a-f]{64}$')
  )
);
alter table public.game_players enable row level security;
revoke all on public.game_players from public, anon, authenticated;
grant select, insert, update, delete on public.game_players to service_role;

-- Install the trigger before the backfill so new member IDs are always covered.
create function public.add_member_game_player()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.game_players (id, member_id) values (new.id, new.id);
  return new;
end;
$$;
revoke all on function public.add_member_game_player() from public, anon, authenticated;
create trigger add_member_game_player after insert on public.users
for each row execute function public.add_member_game_player();

insert into public.game_players (id, member_id)
select id, id from public.users
on conflict (id) do nothing;

alter table public.game_settings
  drop constraint game_settings_user_id_fkey,
  add constraint game_settings_user_id_fkey foreign key (user_id) references public.game_players(id) on delete cascade;
alter table public.runner_runs
  drop constraint runner_runs_user_id_fkey,
  add constraint runner_runs_user_id_fkey foreign key (user_id) references public.game_players(id) on delete cascade;
alter table public.aiesecdle_plays
  drop constraint aiesecdle_plays_user_id_fkey,
  add constraint aiesecdle_plays_user_id_fkey foreign key (user_id) references public.game_players(id) on delete cascade;
alter table public.deep_cuts_plays
  drop constraint deep_cuts_plays_user_id_fkey,
  add constraint deep_cuts_plays_user_id_fkey foreign key (user_id) references public.game_players(id) on delete cascade;
alter table public.mafia_games
  drop constraint mafia_games_host_id_fkey,
  add constraint mafia_games_host_id_fkey foreign key (host_id) references public.game_players(id) on delete cascade;
alter table public.mafia_signals
  drop constraint mafia_signals_from_id_fkey,
  drop constraint mafia_signals_to_id_fkey,
  add constraint mafia_signals_from_id_fkey foreign key (from_id) references public.game_players(id) on delete cascade,
  add constraint mafia_signals_to_id_fkey foreign key (to_id) references public.game_players(id) on delete cascade;

drop function public.runner_bests(timestamptz);
create function public.runner_bests(p_since timestamptz, p_guest boolean default false)
returns table (user_id uuid, best integer, achieved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.user_id) r.user_id, r.score, r.finished_at
  from public.runner_runs r
  join public.game_players p on p.id = r.user_id
  where (p.member_id is null) = p_guest
    and r.score is not null and (p_since is null or r.finished_at >= p_since)
  order by r.user_id, r.score desc, r.finished_at asc;
$$;
revoke all on function public.runner_bests(timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.runner_bests(timestamptz, boolean) to service_role;

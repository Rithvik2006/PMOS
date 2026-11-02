-- A Synergy Meet can be held with a PM Manager instead of another team.
-- synergy_user_id holds that PM Manager; a meeting points at a team or a
-- PM Manager, never both.
alter table public.engagement_meetings
  add column if not exists synergy_user_id uuid references public.users(id) on delete set null;

alter table public.engagement_meetings
  drop constraint if exists engagement_meetings_synergy_one_target;
alter table public.engagement_meetings
  add constraint engagement_meetings_synergy_one_target
  check (synergy_team_id is null or synergy_user_id is null);

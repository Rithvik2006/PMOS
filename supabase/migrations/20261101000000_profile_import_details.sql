-- Profile details imported from the LC HR sheet that have no column on
-- personal_details. Two tables, because they're visible to different people:
--
--   profile_extra_details      LinkedIn, pronouns, gender, EXPA, "WHY of
--                              AIESEC", … — org managers and the person
--                              themselves (on their own Profile page).
--   profile_sensitive_details  parent/guardian contacts, membership
--                              undertaking — org managers only.
--
-- Each row belongs to exactly one person: a user (anyone with a login) or a
-- team member (a Junior Manager without a login yet). Written only by org
-- managers through the import (server action), never by the person.

create table public.profile_extra_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users(id) on delete cascade,
  team_member_id uuid unique references public.team_members(id) on delete cascade,
  details jsonb not null default '{}'::jsonb, -- { "LinkedIn Profile": "…", … }
  source text,
  imported_at timestamptz not null default now(),
  imported_by uuid references public.users(id) on delete set null,
  constraint profile_extra_details_one_owner check (num_nonnulls(user_id, team_member_id) = 1)
);

create table public.profile_sensitive_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users(id) on delete cascade,
  team_member_id uuid unique references public.team_members(id) on delete cascade,
  details jsonb not null default '{}'::jsonb,
  source text,
  imported_at timestamptz not null default now(),
  imported_by uuid references public.users(id) on delete set null,
  constraint profile_sensitive_details_one_owner check (num_nonnulls(user_id, team_member_id) = 1)
);

alter table public.profile_extra_details enable row level security;
alter table public.profile_sensitive_details enable row level security;

create policy profile_extra_details_select on public.profile_extra_details for select using (
  app.is_org_manager()
  or (user_id is not null and user_id = app.current_user_id())
  or (team_member_id is not null and team_member_id = app.current_team_member_id())
);
create policy profile_extra_details_write on public.profile_extra_details for all
  using (app.is_org_manager()) with check (app.is_org_manager());

create policy profile_sensitive_details_select on public.profile_sensitive_details for select using (app.is_org_manager());
create policy profile_sensitive_details_write on public.profile_sensitive_details for all
  using (app.is_org_manager()) with check (app.is_org_manager());

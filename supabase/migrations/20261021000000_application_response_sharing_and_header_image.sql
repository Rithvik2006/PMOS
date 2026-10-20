-- Internal Roles (applications):
--   1. Header image per form (Google-Forms-style banner).
--   2. Per-application response sharing with specific Senior Managers / Vice
--      Presidents (read-only access to the form and every response).
--   3. Management rights aligned with the app layer: RLS used to let every
--      Vice President create/edit/delete applications and read every
--      response, while the app only let org managers (admin, LCP, PM Manager,
--      People Management VP via app.is_pm_manager()) in. Other VPs now get
--      read access per application through the share list instead.

alter table public.applications add column if not exists header_image_url text;

create table public.application_response_viewers (
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  primary key (application_id, user_id)
);
create index application_response_viewers_user_idx on public.application_response_viewers(user_id);
alter table public.application_response_viewers enable row level security;

-- Security definer so policies on applications/application_submissions can
-- consult the share list without recursing through its own RLS. Only an
-- active Senior Manager or Vice President counts, so a viewer who changes
-- role loses access without the row being cleaned up.
create or replace function app.can_view_application_responses(p_application_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.application_response_viewers v
    join public.users u on u.id = v.user_id and u.is_active
    where v.application_id = p_application_id
      and v.user_id = auth.uid()
      and u.role in ('senior_manager', 'vice_president')
  );
$$;

-- Mirrors isOrgManager() in lib/auth/guards.ts (is_pm_manager() already
-- covers the People Management VP).
create or replace function app.can_manage_applications()
returns boolean language sql stable security definer set search_path to '' as $$
  select app.is_admin() or app.is_pm_manager() or app.is_lcp();
$$;

create policy application_response_viewers_select on public.application_response_viewers
  for select using (app.can_manage_applications() or user_id = app.current_user_id());
create policy application_response_viewers_insert on public.application_response_viewers
  for insert with check (app.can_manage_applications());
create policy application_response_viewers_delete on public.application_response_viewers
  for delete using (app.can_manage_applications());

drop policy applications_insert on public.applications;
drop policy applications_update on public.applications;
drop policy applications_delete on public.applications;
create policy applications_insert on public.applications for insert with check (app.can_manage_applications());
create policy applications_update on public.applications for update using (app.can_manage_applications()) with check (app.can_manage_applications());
create policy applications_delete on public.applications for delete using (app.can_manage_applications());

-- Whether the current user is in an application's fill audience — the same
-- rules the old applications_select policy inlined. Kept separate from
-- response sharing: being shared a form's responses lets someone read it,
-- never fill it, and a shared SM who is in the audience can still fill it.
create or replace function app.is_in_application_audience(p_application_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.applications a
    where a.id = p_application_id
      and (
        a.audience_type = 'everyone'
        or (a.audience_type = 'specific_people' and exists (
          select 1 from public.application_audience_members m
          where m.application_id = a.id
            and (m.user_id = app.current_user_id() or m.team_member_id = app.current_team_member_id())))
        or (a.audience_type = 'department' and a.audience_department_id = any (app.current_department_ids()))
        or (a.audience_type = 'department_senior_managers' and app."current_role"() = 'senior_manager' and a.audience_department_id = any (app.current_department_ids()))
        or (a.audience_type = 'department_junior_managers' and app."current_role"() = 'junior_manager' and a.audience_department_id = any (app.current_department_ids()))
        or (a.audience_type = 'all_senior_managers' and app."current_role"() = 'senior_manager')
        or (a.audience_type = 'all_junior_managers' and app."current_role"() = 'junior_manager')
      )
  );
$$;

-- The caller's own fillable application ids, for the Internal Roles list
-- (RLS alone can't tell "in the audience" apart from "shared responses").
create or replace function public.my_application_audience_ids()
returns setof uuid language sql stable security invoker set search_path to '' as $$
  select a.id from public.applications a where app.is_in_application_audience(a.id);
$$;
grant execute on function public.my_application_audience_ids() to authenticated;

drop policy applications_select on public.applications;
create policy applications_select on public.applications for select using (
  app.can_manage_applications()
  or app.can_view_application_responses(id)
  or app.is_in_application_audience(id)
);

-- Filling still requires being in the audience, even when the form's
-- responses are shared with you.
drop policy application_submissions_insert on public.application_submissions;
create policy application_submissions_insert on public.application_submissions for insert with check (
  app.is_in_application_audience(application_id)
  and (
    ((app."current_role"() = 'junior_manager') and (team_member_id = app.current_team_member_id()) and (user_id is null))
    or ((app."current_role"() = 'senior_manager') and (user_id = app.current_user_id()) and (team_member_id is null))
  )
);

drop policy application_submissions_select on public.application_submissions;
create policy application_submissions_select on public.application_submissions for select using (
  app.can_manage_applications()
  or app.can_view_application_responses(application_id)
  or team_member_id = app.current_team_member_id()
  or user_id = app.current_user_id()
);

drop policy application_sections_insert on public.application_sections;
drop policy application_sections_update on public.application_sections;
drop policy application_sections_delete on public.application_sections;
create policy application_sections_insert on public.application_sections for insert with check (app.can_manage_applications());
create policy application_sections_update on public.application_sections for update using (app.can_manage_applications()) with check (app.can_manage_applications());
create policy application_sections_delete on public.application_sections for delete using (app.can_manage_applications());

drop policy application_questions_insert on public.application_questions;
drop policy application_questions_update on public.application_questions;
drop policy application_questions_delete on public.application_questions;
create policy application_questions_insert on public.application_questions for insert with check (app.can_manage_applications());
create policy application_questions_update on public.application_questions for update using (app.can_manage_applications()) with check (app.can_manage_applications());
create policy application_questions_delete on public.application_questions for delete using (app.can_manage_applications());

drop policy application_resources_insert on public.application_resources;
drop policy application_resources_delete on public.application_resources;
create policy application_resources_insert on public.application_resources for insert with check (app.can_manage_applications());
create policy application_resources_delete on public.application_resources for delete using (app.can_manage_applications());

drop policy application_audience_members_select on public.application_audience_members;
drop policy application_audience_members_insert on public.application_audience_members;
drop policy application_audience_members_delete on public.application_audience_members;
create policy application_audience_members_select on public.application_audience_members for select using (
  app.can_manage_applications() or team_member_id = app.current_team_member_id() or user_id = app.current_user_id());
create policy application_audience_members_insert on public.application_audience_members for insert with check (app.can_manage_applications());
create policy application_audience_members_delete on public.application_audience_members for delete using (app.can_manage_applications());

-- PDP tribe sessions: calendar events visible only to one tribe
-- (subcategory) — its enrolled Junior Managers and its tribe responsibles —
-- that those JMs RSVP to themselves, with attendance the responsibles mark
-- afterwards.

alter table public.calendar_events
  add column pdp_subcategory_id uuid references public.pdp_subcategories(id) on delete cascade;
create index calendar_events_pdp_subcategory_idx on public.calendar_events(pdp_subcategory_id)
  where pdp_subcategory_id is not null;

alter table public.calendar_events drop constraint calendar_events_visibility_check;
alter table public.calendar_events add constraint calendar_events_visibility_check
  check (visibility = any (array['only_me', 'leadership', 'senior_managers', 'junior_managers', 'all_departments', 'everyone', 'pdp_tribe']));
-- A tribe event always names its tribe, and only tribe events do.
alter table public.calendar_events add constraint calendar_events_pdp_tribe_check
  check ((visibility = 'pdp_tribe') = (pdp_subcategory_id is not null));

-- Whether the caller is an active (not withdrawn) member of the tribe.
create or replace function app.is_pdp_tribe_member(p_subcategory_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.pdp_enrollments e
    where e.subcategory_id = p_subcategory_id
      and e.team_member_id = app.current_team_member_id()
      and e.status <> 'withdrawn'
  );
$$;

-- ---- calendar_events: tribe responsibles create/see/manage their tribe's
-- sessions; enrolled JMs see them. Other roles' rules are unchanged.
drop policy calendar_events_insert on public.calendar_events;
create policy calendar_events_insert on public.calendar_events for insert with check (
  app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (app."current_role"() = 'vice_president'::user_role)
  or ((app."current_role"() = 'senior_manager'::user_role) and (visibility = any (array['only_me', 'junior_managers'])))
  or (visibility = 'pdp_tribe' and app.is_pdp_tribe_leader(pdp_subcategory_id))
);

drop policy calendar_events_select on public.calendar_events;
create policy calendar_events_select on public.calendar_events for select using (
  (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (app."current_role"() = 'vice_president'::user_role)
  or ((app."current_role"() = 'senior_manager'::user_role) and (visibility = any (array['senior_managers', 'junior_managers', 'all_departments', 'everyone'])))
  or (visibility = 'pdp_tribe' and app.is_pdp_tribe_leader(pdp_subcategory_id))
);

drop policy calendar_events_select_jm on public.calendar_events;
create policy calendar_events_select_jm on public.calendar_events for select using (
  (app."current_role"() = 'junior_manager'::user_role)
  and (
    visibility = any (array['junior_managers', 'all_departments', 'everyone'])
    or (visibility = 'pdp_tribe' and app.is_pdp_tribe_member(pdp_subcategory_id))
  )
);

drop policy calendar_events_update on public.calendar_events;
create policy calendar_events_update on public.calendar_events for update
  using (
    (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
    or (visibility = 'pdp_tribe' and app.is_pdp_tribe_leader(pdp_subcategory_id))
  )
  with check (
    (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
    or (visibility = 'pdp_tribe' and app.is_pdp_tribe_leader(pdp_subcategory_id))
  );

drop policy calendar_events_delete on public.calendar_events;
create policy calendar_events_delete on public.calendar_events for delete using (
  (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (visibility = 'pdp_tribe' and app.is_pdp_tribe_leader(pdp_subcategory_id))
);

-- ---- event_attendance: a JM RSVPs for themselves to their tribe's sessions.
create policy event_attendance_insert_tribe_jm on public.event_attendance for insert with check (
  (app."current_role"() = 'junior_manager'::user_role)
  and team_member_id = app.current_team_member_id()
  and marked_by = app.current_user_id()
  and exists (
    select 1 from public.calendar_events e
    where e.id = calendar_event_id and e.visibility = 'pdp_tribe' and app.is_pdp_tribe_member(e.pdp_subcategory_id))
);
create policy event_attendance_update_tribe_jm on public.event_attendance for update
  using (
    (app."current_role"() = 'junior_manager'::user_role)
    and team_member_id = app.current_team_member_id()
    and exists (
      select 1 from public.calendar_events e
      where e.id = calendar_event_id and e.visibility = 'pdp_tribe' and app.is_pdp_tribe_member(e.pdp_subcategory_id))
  )
  with check (
    (app."current_role"() = 'junior_manager'::user_role)
    and team_member_id = app.current_team_member_id()
    and marked_by = app.current_user_id()
    and exists (
      select 1 from public.calendar_events e
      where e.id = calendar_event_id and e.visibility = 'pdp_tribe' and app.is_pdp_tribe_member(e.pdp_subcategory_id))
  );

-- ---- Who actually attended a tribe session, marked by the tribe's
-- responsibles (or PDP managers) afterwards.
create table public.pdp_session_attendance (
  calendar_event_id uuid not null references public.calendar_events(id) on delete cascade,
  team_member_id uuid not null references public.team_members(id) on delete cascade,
  status text not null check (status in ('present', 'late', 'excused_absence', 'unexcused_absence')),
  remarks text check (char_length(remarks) <= 500),
  marked_by uuid default auth.uid() references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (calendar_event_id, team_member_id)
);
create index pdp_session_attendance_member_idx on public.pdp_session_attendance(team_member_id);
alter table public.pdp_session_attendance enable row level security;

-- PDP managers (admin, LCP, PM Managers, VPs — as in the PDP Tribes console)
-- or a responsible of the session's tribe.
create or replace function app.can_mark_pdp_session(p_calendar_event_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.calendar_events e
    where e.id = p_calendar_event_id
      and e.visibility = 'pdp_tribe'
      and (
        app.is_admin() or app.is_pm_manager() or app.is_lcp()
        or app."current_role"() = 'vice_president'::public.user_role
        or app.is_pdp_tribe_leader(e.pdp_subcategory_id)
      )
  );
$$;

create policy pdp_session_attendance_select on public.pdp_session_attendance for select using (
  app.can_mark_pdp_session(calendar_event_id) or team_member_id = app.current_team_member_id()
);
create policy pdp_session_attendance_insert on public.pdp_session_attendance for insert with check (
  app.can_mark_pdp_session(calendar_event_id)
);
create policy pdp_session_attendance_update on public.pdp_session_attendance for update
  using (app.can_mark_pdp_session(calendar_event_id))
  with check (app.can_mark_pdp_session(calendar_event_id));
create policy pdp_session_attendance_delete on public.pdp_session_attendance for delete using (
  app.can_mark_pdp_session(calendar_event_id)
);

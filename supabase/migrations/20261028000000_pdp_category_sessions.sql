-- PDP tribe sessions for a whole category, alongside the per-subcategory
-- sessions: a "pdp_tribe" calendar event now targets exactly one of a
-- category or a subcategory.
--
-- Category session:
--   * scheduled by the category's responsibles (or PDP managers)
--   * seen by every JM enrolled in any of its subcategories, the category's
--     responsibles and its subcategories' responsibles
--   * attendance marked by any of those responsibles (or PDP managers)

alter table public.calendar_events
  add column pdp_category_id uuid references public.pdp_categories(id) on delete cascade;
create index calendar_events_pdp_category_idx on public.calendar_events(pdp_category_id)
  where pdp_category_id is not null;

alter table public.calendar_events drop constraint calendar_events_pdp_tribe_check;
alter table public.calendar_events add constraint calendar_events_pdp_tribe_check
  check (
    (visibility = 'pdp_tribe' and num_nonnulls(pdp_category_id, pdp_subcategory_id) = 1)
    or (visibility <> 'pdp_tribe' and pdp_category_id is null and pdp_subcategory_id is null)
  );

-- The category's own responsibles.
create or replace function app.is_pdp_category_owner(p_category_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.pdp_category_tribe_leaders
    where category_id = p_category_id and user_id = auth.uid()
  );
$$;

-- Any responsible within the category: of the category itself or of one of
-- its subcategories.
create or replace function app.is_pdp_category_responsible(p_category_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select app.is_pdp_category_owner(p_category_id)
    or exists (
      select 1 from public.pdp_subcategory_tribe_leaders l
      join public.pdp_subcategories s on s.id = l.subcategory_id
      where s.category_id = p_category_id and l.user_id = auth.uid()
    );
$$;

-- Whether the caller is actively enrolled in any subcategory of the category.
create or replace function app.is_pdp_category_member(p_category_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.pdp_enrollments e
    join public.pdp_subcategories s on s.id = e.subcategory_id
    where s.category_id = p_category_id
      and e.team_member_id = app.current_team_member_id()
      and e.status <> 'withdrawn'
  );
$$;

-- ---- calendar_events
drop policy calendar_events_insert on public.calendar_events;
create policy calendar_events_insert on public.calendar_events for insert with check (
  app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (app."current_role"() = 'vice_president'::user_role)
  or ((app."current_role"() = 'senior_manager'::user_role) and (visibility = any (array['only_me', 'junior_managers'])))
  or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_leader(pdp_subcategory_id))
  or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_owner(pdp_category_id))
);

drop policy calendar_events_select on public.calendar_events;
create policy calendar_events_select on public.calendar_events for select using (
  (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (app."current_role"() = 'vice_president'::user_role)
  or ((app."current_role"() = 'senior_manager'::user_role) and (visibility = any (array['senior_managers', 'junior_managers', 'all_departments', 'everyone'])))
  or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_leader(pdp_subcategory_id))
  or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_responsible(pdp_category_id))
);

drop policy calendar_events_select_jm on public.calendar_events;
create policy calendar_events_select_jm on public.calendar_events for select using (
  (app."current_role"() = 'junior_manager'::user_role)
  and (
    visibility = any (array['junior_managers', 'all_departments', 'everyone'])
    or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_member(pdp_subcategory_id))
    or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_member(pdp_category_id))
  )
);

drop policy calendar_events_update on public.calendar_events;
create policy calendar_events_update on public.calendar_events for update
  using (
    (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
    or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_leader(pdp_subcategory_id))
    or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_owner(pdp_category_id))
  )
  with check (
    (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
    or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_leader(pdp_subcategory_id))
    or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_owner(pdp_category_id))
  );

drop policy calendar_events_delete on public.calendar_events;
create policy calendar_events_delete on public.calendar_events for delete using (
  (created_by = app.current_user_id()) or app.is_admin() or app.is_pm_manager() or app.is_lcp()
  or (visibility = 'pdp_tribe' and pdp_subcategory_id is not null and app.is_pdp_tribe_leader(pdp_subcategory_id))
  or (visibility = 'pdp_tribe' and pdp_category_id is not null and app.is_pdp_category_owner(pdp_category_id))
);

-- ---- event_attendance: JMs RSVP themselves to their category's sessions too.
create or replace function app.is_pdp_session_member(p_calendar_event_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.calendar_events e
    where e.id = p_calendar_event_id
      and e.visibility = 'pdp_tribe'
      and (
        (e.pdp_subcategory_id is not null and app.is_pdp_tribe_member(e.pdp_subcategory_id))
        or (e.pdp_category_id is not null and app.is_pdp_category_member(e.pdp_category_id))
      )
  );
$$;

drop policy event_attendance_insert_tribe_jm on public.event_attendance;
create policy event_attendance_insert_tribe_jm on public.event_attendance for insert with check (
  (app."current_role"() = 'junior_manager'::user_role)
  and team_member_id = app.current_team_member_id()
  and marked_by = app.current_user_id()
  and app.is_pdp_session_member(calendar_event_id)
);
drop policy event_attendance_update_tribe_jm on public.event_attendance;
create policy event_attendance_update_tribe_jm on public.event_attendance for update
  using (
    (app."current_role"() = 'junior_manager'::user_role)
    and team_member_id = app.current_team_member_id()
    and app.is_pdp_session_member(calendar_event_id)
  )
  with check (
    (app."current_role"() = 'junior_manager'::user_role)
    and team_member_id = app.current_team_member_id()
    and marked_by = app.current_user_id()
    and app.is_pdp_session_member(calendar_event_id)
  );

-- ---- pdp_session_attendance: who may record attendance for a session.
create or replace function app.can_mark_pdp_session(p_calendar_event_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.calendar_events e
    where e.id = p_calendar_event_id
      and e.visibility = 'pdp_tribe'
      and (
        app.is_admin() or app.is_pm_manager() or app.is_lcp()
        or app."current_role"() = 'vice_president'::public.user_role
        or (e.pdp_subcategory_id is not null and app.is_pdp_tribe_leader(e.pdp_subcategory_id))
        or (e.pdp_category_id is not null and app.is_pdp_category_responsible(e.pdp_category_id))
      )
  );
$$;

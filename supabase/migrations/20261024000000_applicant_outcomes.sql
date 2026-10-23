-- Internal Roles: applicants can see the outcome marked on their own
-- responses (selected, not selected, ...). Through a function rather than a
-- select policy so only the outcome itself is exposed — the outcome note
-- stays internal to the people managing the form.

create or replace function public.my_application_outcomes()
returns table (submission_id uuid, application_id uuid, outcome text, decided_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select o.submission_id, o.application_id, o.outcome, o.decided_at
  from public.application_submission_outcomes o
  join public.application_submissions s on s.id = o.submission_id
  where (s.team_member_id is not null and s.team_member_id = app.current_team_member_id())
     or (s.user_id is not null and s.user_id = app.current_user_id());
$$;
revoke all on function public.my_application_outcomes() from public, anon;
grant execute on function public.my_application_outcomes() to authenticated;

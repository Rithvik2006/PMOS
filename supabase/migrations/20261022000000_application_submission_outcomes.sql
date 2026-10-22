-- Internal Roles: what happened after someone applied (selected, not
-- selected, ...), marked per response by org managers. Kept out of
-- application_submissions on purpose: applicants can update their own
-- submission rows, and must never be able to mark themselves selected.

create table public.application_submission_outcomes (
  submission_id uuid primary key references public.application_submissions(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  outcome text not null check (outcome in ('selected', 'waitlisted', 'not_selected', 'withdrew')),
  note text check (char_length(note) <= 500),
  decided_at timestamptz not null default now(),
  decided_by uuid default auth.uid() references public.users(id) on delete set null
);
create index application_submission_outcomes_application_idx on public.application_submission_outcomes(application_id);
alter table public.application_submission_outcomes enable row level security;

-- Readable by whoever can read the responses themselves; never by the
-- applicant (unless they're also a manager/viewer).
create policy application_submission_outcomes_select on public.application_submission_outcomes for select using (
  app.can_manage_applications() or app.can_view_application_responses(application_id)
);

-- application_id must be the submission's own application, so the
-- denormalised column can't be used to dodge the select policy.
create policy application_submission_outcomes_insert on public.application_submission_outcomes for insert with check (
  app.can_manage_applications()
  and exists (
    select 1 from public.application_submissions s
    where s.id = submission_id and s.application_id = application_submission_outcomes.application_id)
);
create policy application_submission_outcomes_update on public.application_submission_outcomes for update
  using (app.can_manage_applications())
  with check (
    app.can_manage_applications()
    and exists (
      select 1 from public.application_submissions s
      where s.id = submission_id and s.application_id = application_submission_outcomes.application_id)
  );
create policy application_submission_outcomes_delete on public.application_submission_outcomes for delete using (
  app.can_manage_applications()
);

-- A PDP subcategory can have several quizzes instead of one. Each quiz has a
-- name, an optional description and, if timed, a window (start/end) outside
-- which it can't be taken. Questions and attempts now belong to a quiz.
-- There was no quiz data yet, so the new quiz_id columns can be NOT NULL.

create table public.pdp_quizzes (
  id uuid primary key default gen_random_uuid(),
  subcategory_id uuid not null references public.pdp_subcategories (id) on delete cascade,
  title text not null,
  description text,
  is_timed boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  quiz_order integer not null default 0,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pdp_quizzes_window check (
    (not is_timed and starts_at is null and ends_at is null)
    or (is_timed and starts_at is not null and ends_at is not null and ends_at > starts_at)
  )
);

create index pdp_quizzes_subcategory_idx on public.pdp_quizzes (subcategory_id, quiz_order);

alter table public.pdp_quizzes enable row level security;

create policy pdp_quizzes_select on public.pdp_quizzes for select using (true);
create policy pdp_quizzes_insert on public.pdp_quizzes for insert with check (
  app.is_admin() or app.is_pm_manager() or app.is_lcp() or app.current_role() = 'vice_president'
  or app.is_pdp_tribe_leader(subcategory_id)
);
create policy pdp_quizzes_update on public.pdp_quizzes for update using (
  app.is_admin() or app.is_pm_manager() or app.is_lcp() or app.current_role() = 'vice_president'
  or app.is_pdp_tribe_leader(subcategory_id)
);
create policy pdp_quizzes_delete on public.pdp_quizzes for delete using (
  app.is_admin() or app.is_pm_manager() or app.is_lcp() or app.current_role() = 'vice_president'
  or app.is_pdp_tribe_leader(subcategory_id)
);

alter table public.pdp_quiz_questions
  add column quiz_id uuid not null references public.pdp_quizzes (id) on delete cascade;
create index pdp_quiz_questions_quiz_idx on public.pdp_quiz_questions (quiz_id, question_order);

alter table public.pdp_quiz_attempts
  add column quiz_id uuid not null references public.pdp_quizzes (id) on delete cascade;
create index pdp_quiz_attempts_quiz_idx on public.pdp_quiz_attempts (enrollment_id, quiz_id);

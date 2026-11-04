-- Attempts are numbered per quiz now that a subcategory can have several.
alter table public.pdp_quiz_attempts
  drop constraint pdp_quiz_attempts_enrollment_id_attempt_number_key;
alter table public.pdp_quiz_attempts
  add constraint pdp_quiz_attempts_enrollment_quiz_attempt_key unique (enrollment_id, quiz_id, attempt_number);

-- A quiz gets one attempt unless its tribe responsibles allow retakes, in
-- which case a Junior Manager who fails can try again while it's open.
alter table public.pdp_quizzes
  add column allow_retakes boolean not null default false;

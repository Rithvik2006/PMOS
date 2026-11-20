-- Internal Roles: a shareable link that lets anyone fill a form without a
-- TEA login. The link carries a random token; turning it off (or
-- regenerating it) stops the old link working. Guest responses carry the
-- name and email the person typed instead of a user / team member.

alter table public.applications
  add column if not exists public_link_enabled boolean not null default false,
  add column if not exists public_token text unique;

alter table public.application_submissions
  add column if not exists respondent_name text,
  add column if not exists respondent_email text;

alter table public.application_submissions drop constraint if exists application_submissions_subject_check;
alter table public.application_submissions
  add constraint application_submissions_subject_check check (
    num_nonnulls(team_member_id, user_id) = 1
    or (team_member_id is null and user_id is null and respondent_name is not null and respondent_email is not null)
  );

create index if not exists application_submissions_respondent_email_idx
  on public.application_submissions (application_id, lower(respondent_email))
  where respondent_email is not null;

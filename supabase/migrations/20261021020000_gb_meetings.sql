-- GB Meetings: department-wise General Body meetings where org managers
-- (Administrator, LCP, PM Manager, People Management VP) mark which Junior
-- Managers attended, record each attendee's answers to the standing GBM
-- question set (the "What is MXSI" deck), and generate a report.
--
-- Responses are about members' TLs and wellbeing, so only org managers can
-- read or write any of this — Senior Managers and department VPs never see it.

create type public.gbm_answer_type as enum ('rating_1_10', 'rating_0_10', 'yes_no', 'text');

-- Mirrors isOrgManager() in lib/auth/guards.ts (is_pm_manager() already
-- covers the People Management VP).
create or replace function app.is_org_manager()
returns boolean language sql stable security definer set search_path to '' as $$
  select app.is_admin() or app.is_pm_manager() or app.is_lcp();
$$;

-- The editable question bank new meetings copy from.
create table public.gbm_questions (
  id uuid primary key default gen_random_uuid(),
  section text not null check (length(trim(section)) between 1 and 120),
  question_text text not null check (length(trim(question_text)) between 1 and 1000),
  answer_type public.gbm_answer_type not null,
  -- Whether a "No" answer should be flagged for follow-up in the report
  -- (true for positively-phrased questions like "Do you feel recognised?").
  flag_no boolean not null default true,
  question_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.gbm_meetings (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  held_on date not null,
  title text check (title is null or length(title) <= 200),
  notes text check (notes is null or length(notes) <= 4000),
  status text not null default 'draft' check (status in ('draft', 'finalized')),
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index gbm_meetings_department_idx on public.gbm_meetings(department_id, held_on desc);

-- Each meeting's own copy of the questions it was run with, so editing the
-- bank later never changes an old meeting or its report.
create table public.gbm_meeting_questions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.gbm_meetings(id) on delete cascade,
  source_question_id uuid references public.gbm_questions(id) on delete set null,
  section text not null,
  question_text text not null,
  answer_type public.gbm_answer_type not null,
  flag_no boolean not null default true,
  question_order integer not null
);
create index gbm_meeting_questions_meeting_idx on public.gbm_meeting_questions(meeting_id, question_order);

-- Junior Managers expected at the meeting. team_id is the JM's team at the
-- time of the meeting, so later team changes don't rewrite old reports.
create table public.gbm_attendees (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.gbm_meetings(id) on delete cascade,
  team_member_id uuid not null references public.team_members(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  is_present boolean not null default false,
  absence_reason text check (absence_reason is null or length(absence_reason) <= 500),
  unique (meeting_id, team_member_id)
);

create table public.gbm_responses (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.gbm_meetings(id) on delete cascade,
  attendee_id uuid not null references public.gbm_attendees(id) on delete cascade,
  meeting_question_id uuid not null references public.gbm_meeting_questions(id) on delete cascade,
  rating integer check (rating between 0 and 10),
  yes_no boolean,
  text_answer text check (text_answer is null or length(text_answer) <= 2000),
  remarks text check (remarks is null or length(remarks) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.users(id) on delete set null,
  unique (attendee_id, meeting_question_id)
);
create index gbm_responses_meeting_idx on public.gbm_responses(meeting_id);

alter table public.gbm_questions enable row level security;
alter table public.gbm_meetings enable row level security;
alter table public.gbm_meeting_questions enable row level security;
alter table public.gbm_attendees enable row level security;
alter table public.gbm_responses enable row level security;

create policy gbm_questions_all on public.gbm_questions
  for all using (app.is_org_manager()) with check (app.is_org_manager());
create policy gbm_meetings_all on public.gbm_meetings
  for all using (app.is_org_manager()) with check (app.is_org_manager());
create policy gbm_meeting_questions_all on public.gbm_meeting_questions
  for all using (app.is_org_manager()) with check (app.is_org_manager());
create policy gbm_attendees_all on public.gbm_attendees
  for all using (app.is_org_manager()) with check (app.is_org_manager());
create policy gbm_responses_all on public.gbm_responses
  for all using (app.is_org_manager()) with check (app.is_org_manager());

-- Seed the question bank from the GB Meeting deck.
insert into public.gbm_questions (section, question_text, answer_type, flag_no, question_order) values
  ('Check-ins', 'If your AIESEC journey so far were a Bollywood film genre, what would it be, and why?', 'text', false, 10),
  ('Overall Experience', 'Rate your experience as of now on a scale of 1 - 10', 'rating_1_10', false, 20),
  ('Meetings Quality', 'Rate your Team Meetings out of 10.', 'rating_1_10', false, 30),
  ('Meetings Quality', 'Rate your Department Meetings out of 10.', 'rating_1_10', false, 40),
  ('Meetings Quality', 'Rate Synergy Meetings out of 10.', 'rating_1_10', false, 50),
  ('Job Design and Support', 'How clear are you about your job role and what''s expected of you?', 'rating_1_10', false, 60),
  ('Job Design and Support', 'Has your JD pushed you to grow - personally or professionally?', 'yes_no', true, 70),
  ('Job Design and Support', 'How satisfied are you with your onboarding and induction into the LC?', 'rating_1_10', false, 80),
  ('Job Design and Support', 'Has your TL reviewed your PDP with you? Is it helping you track your growth?', 'yes_no', true, 90),
  ('Community and Engagement', 'Have you had spaces to connect with people inside and outside your team (internal & external network)?', 'yes_no', true, 100),
  ('Community and Engagement', 'How satisfied are you with the frequency of team meets, dept touchpoints, and LC forums?', 'rating_1_10', false, 110),
  ('Community and Engagement', 'How well does iComm (WhatsApp, Instagram, mailers) drive information and culture down to you?', 'rating_1_10', false, 120),
  ('Community and Engagement', 'Do you feel like your personal wellbeing is cared for - beyond just operations?', 'yes_no', true, 130),
  ('Community and Engagement', 'Are you able to maintain a balance between AIESEC and your life outside it?', 'yes_no', true, 140),
  ('Team Practices and Performance', 'Do your team meetings actually help you sync, solve problems, and learn together?', 'yes_no', true, 150),
  ('Team Practices and Performance', 'Does your team have spaces for personal bonding - not just work?', 'yes_no', true, 160),
  ('Team Practices and Performance', 'Are you clear about your team''s current goals and your weekly priorities via the accountability system?', 'yes_no', true, 170),
  ('Team Practices and Performance', 'How satisfied are you with how your TL tracks and supports your performance and development?', 'rating_1_10', false, 180),
  ('Team Practices and Performance', 'Do you feel recognized for your work? Does your team give you feedback that actually helps you grow?', 'yes_no', true, 190),
  ('iXP, RnR, Knowledge', 'How aware are you about the iXP campaign and are you interested?', 'rating_1_10', false, 200),
  ('iXP, RnR, Knowledge', 'How aware are you about the RnR model in your LC?', 'rating_1_10', false, 210),
  ('NPS, LPS and MB Pipeline', 'How likely are you to recommend AIESEC as a leadership development platform? What would make this score higher?', 'rating_0_10', false, 220),
  ('NPS, LPS and MB Pipeline', 'How likely are you to recommend the AIESEC experience to a friend? What would make this score higher?', 'rating_0_10', false, 230),
  ('NPS, LPS and MB Pipeline', 'Which MB/EB portfolio would you want to apply for in the next cycle?', 'text', false, 240),
  ('NPS, LPS and MB Pipeline', 'Would you like to explore any other portfolio for a couple of weeks?', 'yes_no', false, 250),
  ('Suggestions', 'One thing you''d change to make your AIESEC experience even better?', 'text', false, 260),
  ('Check-out', 'If you could add one superpower to your TL, what would it be?', 'text', false, 270);

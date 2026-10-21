-- AI summary of a GB Meeting's remarks and text answers (overall, per
-- section, per team), generated on demand from the report page and stored
-- so it isn't regenerated — and re-billed — on every view.
alter table public.gbm_meetings
  add column if not exists ai_summary jsonb,
  add column if not exists ai_summary_generated_at timestamptz,
  add column if not exists ai_summary_model text;

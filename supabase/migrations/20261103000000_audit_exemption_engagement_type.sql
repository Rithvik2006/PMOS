-- Relax a Team Leader from just one compulsory engagement type (e.g. only
-- "Chill Space") instead of the whole Engagement module. Such a row has
-- module_key = 'engagement' and engagement_type set; a row with
-- engagement_type null still relaxes the whole module.
alter table public.audit_exemptions
  add column if not exists engagement_type text;

alter table public.audit_exemptions
  drop constraint if exists audit_exemptions_engagement_type_module;
alter table public.audit_exemptions
  add constraint audit_exemptions_engagement_type_module
  check (engagement_type is null or module_key = 'engagement');

-- One row per module, or per module + engagement type.
drop index if exists public.audit_exemptions_module_unique;
create unique index audit_exemptions_module_unique
  on public.audit_exemptions (audit_cycle_id, team_leader_id, module_key, coalesce(engagement_type, ''))
  where question_id is null;

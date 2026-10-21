-- GB Meetings settings (single row, like pdp_settings). For now just the
-- switch for the AI summary of remarks; when off, the report hides the AI
-- summary and nothing is sent to the AI service.
create table public.gbm_settings (
  id smallint primary key default 1 check (id = 1),
  ai_summary_enabled boolean not null default true,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.gbm_settings (id) values (1);

alter table public.gbm_settings enable row level security;
create policy gbm_settings_select on public.gbm_settings for select using (app.is_org_manager());
create policy gbm_settings_update on public.gbm_settings
  for update using (app.is_org_manager()) with check (app.is_org_manager());

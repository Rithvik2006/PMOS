-- Reports: one org-wide settings row. For now it holds the switch that
-- lets Senior Managers download their own team's report (off by default;
-- the Department Reports page itself stays org-managers-only).
create table public.report_settings (
  id smallint primary key default 1 check (id = 1),
  sm_team_report_enabled boolean not null default false,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.report_settings (id) values (1);

alter table public.report_settings enable row level security;
-- Everyone signed in can read it: a Senior Manager's page needs to know
-- whether to offer the download.
create policy report_settings_select on public.report_settings for select using (auth.uid() is not null);
create policy report_settings_update on public.report_settings
  for update using (app.is_org_manager()) with check (app.is_org_manager());

-- New term: download everything, then clear the term's data.
--
-- Only server code with the service role calls these functions, after it has
-- checked the caller is an Administrator (app/(dashboard)/organization/new-term).

-- What was downloaded and reset, and by whom. Kept by the reset itself, so
-- there is always a record that a term was cleared. No foreign key on the
-- actor, so the record outlives the account.
create table if not exists public.term_reset_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('data_export', 'files_export', 'reset')),
  actor_id uuid not null,
  actor_name text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.term_reset_events enable row level security;

-- Every table in the app with its row count.
create or replace function public.tea_export_tables()
returns table (table_name text, row_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname
  loop
    table_name := t;
    execute format('select count(*) from public.%I', t) into row_count;
    return next;
  end loop;
end;
$$;

-- Every row of one table, as JSON.
create or replace function public.tea_export_table(p_table text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname = p_table
  ) then
    raise exception 'No such table: %', p_table;
  end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', p_table) into result;
  return result;
end;
$$;

-- Files still held in Supabase Storage.
create or replace function public.tea_storage_objects()
returns table (bucket_id text, name text, size bigint)
language sql
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name, coalesce((o.metadata ->> 'size')::bigint, 0)
  from storage.objects o
  order by o.bucket_id, o.name;
$$;

-- Everything left in the app's tables, as one piece of text. After a reset
-- a stored file is kept only if this text still mentions it.
create or replace function public.tea_kept_text()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
  part text;
  result text := '';
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'term_reset_events'
  loop
    execute format('select coalesce(string_agg(to_jsonb(t)::text, chr(10)), '''') from public.%I t', t) into part;
    result := result || part || chr(10);
  end loop;
  return result;
end;
$$;

-- Clears the term. Keeps:
--   * logins of Administrators, LCPs and PM Managers (and the person resetting);
--   * departments, page visibility and the app's settings rows;
--   * with p_keep_templates, the reusable setup (RnR metrics, performance
--     parameters for the whole org, PDP categories and their content, GB
--     meeting and peer recognition questions, LEC phases, game word lists).
-- Every other row in every table is deleted, and every other login with it.
-- All or nothing: any failure leaves the database as it was.
create or replace function public.tea_new_term_reset(p_actor uuid, p_keep_templates boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  always_keep text[] := array[
    'departments', 'users', 'user_departments', 'archived_pages',
    'rewards_settings', 'pdp_settings', 'gbm_settings', 'report_settings', 'term_reset_events'
  ];
  templates text[] := array[
    'rnr_metric_tabs', 'rnr_metric_parameters', 'reward_task_categories', 'reward_tasks',
    'performance_parameters', 'pdp_categories', 'pdp_subcategories', 'pdp_certificate_templates',
    'pdp_resources', 'pdp_tasks', 'pdp_quizzes', 'pdp_quiz_questions', 'pdp_checkin_questions',
    'gbm_questions', 'peer_questions', 'lec_phases', 'aiesecdle_words', 'aiesecdle_puzzles',
    'deep_cuts_puzzles'
  ];
  keep text[];
  wipe text[];
  kept_users uuid[];
  r record;
  t text;
  n bigint;
  stuck int;
  pass int;
  only_kept text;
  rows_deleted jsonb := '{}'::jsonb;
  logins_deleted int;
begin
  if not exists (select 1 from public.users where id = p_actor and role = 'administrator' and is_active) then
    raise exception 'Only an active Administrator can reset the term.';
  end if;

  keep := always_keep || case when p_keep_templates then templates else array[]::text[] end;
  select coalesce(array_agg(c.relname order by c.relname), array[]::text[]) into wipe
  from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> all(keep);
  select coalesce(array_agg(id), array[]::uuid[]) into kept_users
  from public.users where role in ('administrator', 'lcp', 'pm_manager') or id = p_actor;

  -- The audit-column triggers would undo the changes below (they pin
  -- created_by), so they are off on the kept tables while this runs.
  foreach t in array keep loop
    if to_regclass('public.' || quote_ident(t)) is not null then
      execute format('alter table public.%I disable trigger user', t);
    end if;
  end loop;

  -- A kept login that is also a team member would go with the team member.
  update public.users set team_member_id = null where team_member_id is not null and id = any(kept_users);

  -- Kept rows that point at people leaving or rows being deleted. Links that
  -- cascade or clear themselves are left to do that; a link that would block
  -- the delete is cleared, or moved to the person resetting when it can't be
  -- empty, or (for a link to a deleted row) the kept row goes too.
  for r in
    select cl.relname as src, a.attname as col, a.attnotnull as required, rc.relname as dst, c.confdeltype as on_delete
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_class rc on rc.oid = c.confrelid
    join pg_namespace rn on rn.oid = rc.relnamespace
    where c.contype = 'f' and n.nspname = 'public' and rn.nspname = 'public'
      and cl.relname = any(keep) and array_length(c.conkey, 1) = 1
      and c.confdeltype in ('a', 'r')
  loop
    -- Only kept logins' own rows; the others are about to go.
    only_kept := case when r.src = 'users' then ' and id = any($' || case when r.required then '2' else '1' end || ')' else '' end;
    if r.dst = 'users' then
      if r.required then
        execute format('update public.%I set %I = $1 where %I is not null and %I <> all($2)%s', r.src, r.col, r.col, r.col, only_kept)
          using p_actor, kept_users;
      else
        execute format('update public.%I set %I = null where %I is not null and %I <> all($1)%s', r.src, r.col, r.col, r.col, only_kept)
          using kept_users;
      end if;
    elsif r.dst = any(wipe) then
      if r.required then
        execute format('delete from public.%I where %I is not null', r.src, r.col);
      else
        execute format('update public.%I set %I = null where %I is not null', r.src, r.col, r.col);
      end if;
    end if;
  end loop;

  foreach t in array wipe loop
    execute format('select count(*) from public.%I', t) into n;
    if n > 0 then
      rows_deleted := rows_deleted || jsonb_build_object(t, n);
    end if;
  end loop;

  -- Empty every other table. A table another one still points at can only
  -- go once that one is empty, so this goes round until nothing is left.
  for pass in 1..30 loop
    stuck := 0;
    foreach t in array wipe loop
      begin
        execute format('delete from public.%I', t);
      exception when foreign_key_violation then
        stuck := stuck + 1;
      end;
    end loop;
    exit when stuck = 0;
  end loop;
  if stuck > 0 then
    raise exception 'Could not empty every table (% still linked).', stuck;
  end if;

  -- Every other login (their profile row goes with it).
  delete from auth.users where id <> all(kept_users);
  get diagnostics logins_deleted = row_count;

  -- The new term's standings start hidden.
  update public.rewards_settings set standings_public = false;

  foreach t in array keep loop
    if to_regclass('public.' || quote_ident(t)) is not null then
      execute format('alter table public.%I enable trigger user', t);
    end if;
  end loop;

  return jsonb_build_object(
    'rows_deleted', rows_deleted,
    'logins_deleted', logins_deleted,
    'logins_kept', coalesce(array_length(kept_users, 1), 0),
    'templates_kept', p_keep_templates
  );
end;
$$;

revoke all on function public.tea_export_tables() from public, anon, authenticated;
revoke all on function public.tea_export_table(text) from public, anon, authenticated;
revoke all on function public.tea_storage_objects() from public, anon, authenticated;
revoke all on function public.tea_kept_text() from public, anon, authenticated;
revoke all on function public.tea_new_term_reset(uuid, boolean) from public, anon, authenticated;
grant execute on function public.tea_export_tables() to service_role;
grant execute on function public.tea_export_table(text) to service_role;
grant execute on function public.tea_storage_objects() to service_role;
grant execute on function public.tea_kept_text() to service_role;
grant execute on function public.tea_new_term_reset(uuid, boolean) to service_role;

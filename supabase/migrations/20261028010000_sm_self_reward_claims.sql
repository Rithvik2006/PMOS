-- Rewards: a Senior Manager can claim points for themselves. The claim
-- starts pending (awarded_by = user_id = the SM) and only counts once an
-- org manager approves it on the approvals page; until then the SM can edit
-- or delete it. Org-manager awards to Senior Managers are unchanged (still
-- inserted already approved).

create policy reward_entries_insert_sm_self on public.reward_entries for insert with check (
  app."current_role"() = 'senior_manager'::user_role
  and user_id = app.current_user_id()
  and awarded_by = app.current_user_id()
  and team_member_id is null
  and status = 'pending'::reward_entry_status_enum
);

create policy reward_entries_update_sm_self_pending on public.reward_entries for update
  using (
    app."current_role"() = 'senior_manager'::user_role
    and user_id = app.current_user_id()
    and awarded_by = app.current_user_id()
    and team_member_id is null
    and status = 'pending'::reward_entry_status_enum
  )
  with check (
    app."current_role"() = 'senior_manager'::user_role
    and user_id = app.current_user_id()
    and awarded_by = app.current_user_id()
    and team_member_id is null
    and status = 'pending'::reward_entry_status_enum
  );

create policy reward_entries_delete_sm_self_pending on public.reward_entries for delete using (
  app."current_role"() = 'senior_manager'::user_role
  and user_id = app.current_user_id()
  and awarded_by = app.current_user_id()
  and team_member_id is null
  and status = 'pending'::reward_entry_status_enum
);

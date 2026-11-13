-- AIESEC Deep Cuts changes from "one pick per prompt, rarer scores more" to
-- "tap every right answer you know, bank before a wrong tap wipes it".
--
-- A play now keeps, per prompt, the options tapped (in order) and whether
-- the player banked it: [{ "picks": ["france", ...], "banked": true }, ...].
-- `rev` goes up with every write so two tabs can't both append to the same
-- state. Plays from before this change keep `rounds` null with their old
-- `picks` and their score out of 250; the app shows those out of 100.
alter table public.deep_cuts_plays
  add column rounds jsonb,
  add column rev integer not null default 0;

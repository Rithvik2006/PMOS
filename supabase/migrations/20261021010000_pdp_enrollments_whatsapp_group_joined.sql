-- Tribe responsibles tick this once a Junior Manager who picked their PDP
-- tribe has joined (or been added to) the tribe's WhatsApp group.
alter table public.pdp_enrollments add column if not exists whatsapp_group_joined boolean not null default false;

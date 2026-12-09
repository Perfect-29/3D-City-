-- Run only after creating the owner in Supabase Authentication.
-- Replace the UUID and email. This SQL must be run in the SQL editor with elevated
-- project-database privileges. It is not exposed to website users.
insert into public.admin_users(user_id, email, active)
values ('4665380d-972c-4e30-9415-3065f8d10334', 'admin@rokith.dev', true)
on conflict (user_id) do update
set email = excluded.email, active = true;

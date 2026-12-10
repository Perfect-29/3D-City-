begin;

select extensions.plan(29);

set local role postgres;

select set_config('app.test_draft_slug', 'rls-test-' || gen_random_uuid()::text, true);
select set_config('app.test_private_setting', 'rls-test-' || gen_random_uuid()::text, true);
select set_config('app.test_admin_slug', 'rls-admin-' || gen_random_uuid()::text, true);
select set_config('app.test_publication_title', 'RLS test publication ' || gen_random_uuid()::text, true);
select set_config(
  'app.test_contact_email',
  'rls-test-' || gen_random_uuid()::text || '@example.test',
  true
);
select set_config(
  'app.test_admin_id',
  coalesce((select user_id::text from public.admin_users where active = true limit 1), ''),
  true
);

insert into public.projects(title, slug, status)
values ('RLS test draft', current_setting('app.test_draft_slug'), 'draft');
insert into public.website_settings(setting_key, setting_value, public_visible)
values (current_setting('app.test_private_setting'), '"private"', false);

select extensions.ok(
  (select count(*) = 14
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relname in (
       'admin_users', 'profiles', 'projects', 'skills', 'education', 'experience',
       'achievements', 'certifications', 'publications', 'social_links', 'contact_messages',
       'website_settings', 'activity_logs', 'contact_submission_limits'
     )),
  'all application tables exist'
);

select extensions.ok(
  (select count(*) = 14
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relrowsecurity
     and c.relname in (
       'admin_users', 'profiles', 'projects', 'skills', 'education', 'experience',
       'achievements', 'certifications', 'publications', 'social_links', 'contact_messages',
       'website_settings', 'activity_logs', 'contact_submission_limits'
     )),
  'RLS is enabled on every application table'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'admin_users'
      and policyname = 'admin own authorization'
      and cmd = 'SELECT'
  ),
  'admin users have a self-only authorization policy'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'projects'
      and policyname = 'public read published projects'
  ),
  'public project reads are policy protected'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'publications'
      and policyname = 'admin manage publications'
      and cmd = 'ALL'
  ),
  'publication writes require admin authorization'
);

select extensions.ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and not exists (
        select 1
        from unnest(coalesce(p.proconfig, array[]::text[])) config
        where config like 'search_path=%'
      )
  ),
  'all SECURITY DEFINER functions pin search_path'
);

select extensions.is(
  (select count(*)::integer from storage.buckets
   where id in (
     'profile-media', 'project-media', 'achievement-media',
     'certification-media', 'portfolio-documents'
   )),
  5,
  'all requested media buckets exist'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'admin upload portfolio media'
      and with_check ilike '%is_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'public read portfolio media'
  ),
  'storage upload is admin-only and public download is policy-scoped'
);

select extensions.is(
  (select count(*)::integer
   from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename in (
       'profiles', 'projects', 'skills', 'education', 'experience',
       'achievements', 'certifications', 'publications', 'social_links', 'website_settings'
     )),
  10,
  'all public portfolio tables are in the realtime publication'
);

select extensions.ok(
  current_setting('app.test_admin_id') <> '',
  'an active admin is configured for the authorization tests'
);

set local role anon;

select extensions.is(
  (select count(*)::integer from public.projects
   where slug = current_setting('app.test_draft_slug')),
  0,
  'anonymous users cannot read draft projects'
);

select extensions.is(
  (select count(*)::integer from public.publications where title = current_setting('app.test_publication_title')),
  0,
  'anonymous users cannot read draft publications'
);

select extensions.is(
  (select count(*)::integer from public.website_settings
   where setting_key = current_setting('app.test_private_setting')),
  0,
  'anonymous users cannot read private settings'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.contact_messages', 'SELECT'),
  'anonymous users have no direct contact-message read privilege'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.profiles', 'SELECT'),
  'anonymous users cannot directly read profile rows'
);

select extensions.ok(
  not public.is_admin(),
  'anonymous is_admin check returns false'
);

select extensions.ok(
  (public.get_public_portfolio_data() ?& array[
    'profile', 'projects', 'skills', 'education', 'experience',
    'achievements', 'workshops', 'certifications', 'publications',
    'social_links', 'coding_profiles', 'settings'
  ]),
  'anonymous users can call the public portfolio RPC with its expected shape'
);

select extensions.ok(
  not coalesce(
    public.get_public_portfolio_data()->'profile' ? 'phone',
    false
  ),
  'the public portfolio RPC does not expose a profile phone'
);

select extensions.throws_ok(
  $$select public.submit_contact_message('', 'invalid', '', '')$$,
  'P0001',
  'Invalid contact message',
  'contact RPC rejects invalid input'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);

select extensions.ok(not public.is_admin(), 'an authenticated non-admin is not authorized');

select extensions.is(
  (select count(*)::integer from public.admin_users),
  0,
  'an authenticated non-admin cannot read admin authorization rows'
);

select extensions.throws_ok(
  $$insert into public.projects(title, slug, status)
    values ('Unauthorized test', 'rls-unauthorized-' || gen_random_uuid()::text, 'draft')$$,
  '42501',
  null,
  'an authenticated non-admin cannot write portfolio content'
);

select extensions.throws_ok(
  $$insert into public.publications(title, status)
    values ('Unauthorized test publication', 'draft')$$,
  '42501',
  null,
  'an authenticated non-admin cannot write publications'
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('app.test_admin_id'),
    'role', 'authenticated'
  )::text,
  true
);

select extensions.ok(public.is_admin(), 'an active admin is authorized');

select extensions.is(
  (select count(*)::integer from public.admin_users where user_id::text = current_setting('app.test_admin_id')),
  1,
  'an admin can read only their own authorization row'
);

select extensions.lives_ok(
  'select public.submit_contact_message(''RLS test'', current_setting(''app.test_contact_email''), ''Test'', ''Transactional RLS check'')',
  'valid contact submissions are accepted through the RPC'
);

select extensions.is(
  (select count(*)::integer from public.contact_messages
   where sender_email = current_setting('app.test_contact_email')),
  1,
  'authorized admins can read submitted contact messages'
);

select extensions.lives_ok(
  'insert into public.projects(title, slug, status) values (''RLS test admin draft'', current_setting(''app.test_admin_slug''), ''draft'')',
  'an active admin can write portfolio content'
);

select extensions.lives_ok(
  'insert into public.publications(title, status) values (current_setting(''app.test_publication_title''), ''draft'')',
  'an active admin can write publications'
);

select * from extensions.finish();
rollback;

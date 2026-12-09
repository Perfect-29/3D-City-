create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint admin_users_email_check check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null default 'ROKITH S',
  initials text,
  professional_title text,
  academic_background text,
  short_introduction text,
  headline text,
  subtitle text,
  about text,
  career_objective text,
  location text,
  email text,
  phone text,
  profile_image text,
  profile_background_image text,
  resume_url text,
  resume_filename text,
  specialties text[] not null default '{}',
  status text not null default 'published' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  problem_statement text,
  solution text,
  technologies text[] not null default '{}',
  features text[] not null default '{}',
  github_url text,
  demo_url text,
  image_url text,
  category text,
  tone text default 'violet',
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  icon text,
  proficiency integer check (proficiency between 0 and 100),
  visible boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.education (
  id uuid primary key default gen_random_uuid(),
  degree text not null,
  institution text,
  department text,
  university text,
  start_year integer,
  end_year integer,
  cgpa text,
  description text,
  visible boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.experience (
  id uuid primary key default gen_random_uuid(),
  company text,
  role text not null,
  employment_type text,
  start_date date,
  end_date date,
  duration text,
  description text,
  technologies text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experience_dates_check check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organization text,
  description text,
  date date,
  image_url text,
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  issuer text,
  credential_id text,
  credential_url text,
  issue_date date,
  certificate_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  url text not null,
  icon text,
  display_order integer not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_links_url_check check (
    url ~* '^https?://'
    or platform in ('email')
  )
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null,
  sender_email text not null,
  subject text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint contact_name_check check (char_length(sender_name) between 1 and 100),
  constraint contact_email_check check (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint contact_subject_check check (char_length(subject) between 1 and 160),
  constraint contact_message_check check (char_length(message) between 1 and 5000)
);

create table if not exists public.website_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  public_visible boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  created_at timestamptz not null default now()
);

create index if not exists projects_status_order_idx on public.projects(status, display_order);
create index if not exists projects_slug_idx on public.projects(slug);
create index if not exists skills_visible_order_idx on public.skills(visible, display_order);
create index if not exists education_visible_order_idx on public.education(visible, display_order);
create index if not exists experience_status_order_idx on public.experience(status, display_order);
create index if not exists achievements_status_order_idx on public.achievements(status, display_order);
create index if not exists certifications_status_order_idx on public.certifications(status, display_order);
create index if not exists social_visible_order_idx on public.social_links(visible, display_order);
create index if not exists contact_created_idx on public.contact_messages(created_at desc);
create index if not exists contact_unread_idx on public.contact_messages(is_read, created_at desc);
create index if not exists activity_created_idx on public.activity_logs(created_at desc);

create or replace function public.update_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','projects','skills','education','experience','achievements','certifications','social_links','website_settings']
  loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I; create trigger set_updated_at before update on public.%I for each row execute function public.update_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

create or replace function public.log_admin_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_entity_id text;
begin
  v_entity_id := case when tg_op = 'DELETE' then old.id::text else new.id::text end;
  if auth.uid() is not null and public.is_admin() then
    insert into public.activity_logs(admin_user_id, action, entity_type, entity_id)
    values (
      auth.uid(),
      case tg_op when 'INSERT' then 'Created' when 'UPDATE' then 'Updated' else 'Deleted' end,
      tg_table_name,
      v_entity_id
    );
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','projects','skills','education','experience','achievements','certifications','social_links','website_settings']
  loop
    execute format('drop trigger if exists log_admin_activity on public.%I', table_name);
    execute format(
      'create trigger log_admin_activity after insert or update or delete on public.%I for each row execute function public.log_admin_activity()',
      table_name
    );
  end loop;
end;
$$;

alter table public.admin_users enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.skills enable row level security;
alter table public.education enable row level security;
alter table public.experience enable row level security;
alter table public.achievements enable row level security;
alter table public.certifications enable row level security;
alter table public.social_links enable row level security;
alter table public.contact_messages enable row level security;
alter table public.website_settings enable row level security;
alter table public.activity_logs enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = auth.uid()
      and au.active = true
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Public portfolio reads
drop policy if exists "public read published profiles" on public.profiles;
drop policy if exists "public read published projects" on public.projects;
drop policy if exists "public read visible skills" on public.skills;
drop policy if exists "public read public education" on public.education;
drop policy if exists "public read published experience" on public.experience;
drop policy if exists "public read published achievements" on public.achievements;
drop policy if exists "public read published certifications" on public.certifications;
drop policy if exists "public read visible social links" on public.social_links;
drop policy if exists "public read public settings" on public.website_settings;
create policy "public read published profiles" on public.profiles for select using (status = 'published');
create policy "public read published projects" on public.projects for select using (status = 'published');
create policy "public read visible skills" on public.skills for select using (visible = true);
create policy "public read public education" on public.education for select using (visible = true);
create policy "public read published experience" on public.experience for select using (status = 'published');
create policy "public read published achievements" on public.achievements for select using (status = 'published');
create policy "public read published certifications" on public.certifications for select using (status = 'published');
create policy "public read visible social links" on public.social_links for select using (visible = true);
create policy "public read public settings" on public.website_settings for select using (public_visible = true);

-- Admin authorization and management
drop policy if exists "admin own authorization" on public.admin_users;
drop policy if exists "admin manage profiles" on public.profiles;
drop policy if exists "admin manage projects" on public.projects;
drop policy if exists "admin manage skills" on public.skills;
drop policy if exists "admin manage education" on public.education;
drop policy if exists "admin manage experience" on public.experience;
drop policy if exists "admin manage achievements" on public.achievements;
drop policy if exists "admin manage certifications" on public.certifications;
drop policy if exists "admin manage social links" on public.social_links;
drop policy if exists "admin manage settings" on public.website_settings;
drop policy if exists "admin read messages" on public.contact_messages;
drop policy if exists "admin update messages" on public.contact_messages;
drop policy if exists "admin delete messages" on public.contact_messages;
drop policy if exists "admin read activity" on public.activity_logs;
drop policy if exists "admin insert activity" on public.activity_logs;
create policy "admin own authorization" on public.admin_users for select using (user_id = auth.uid() and active = true);
create policy "admin manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage projects" on public.projects for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage skills" on public.skills for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage education" on public.education for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage experience" on public.experience for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage achievements" on public.achievements for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage certifications" on public.certifications for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage social links" on public.social_links for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage settings" on public.website_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admin read messages" on public.contact_messages for select using (public.is_admin());
create policy "admin update messages" on public.contact_messages for update using (public.is_admin()) with check (public.is_admin());
create policy "admin delete messages" on public.contact_messages for delete using (public.is_admin());
create policy "admin read activity" on public.activity_logs for select using (public.is_admin());
create policy "admin insert activity" on public.activity_logs for insert with check (public.is_admin());

revoke all on table public.contact_messages from anon, authenticated;
grant select, update, delete on table public.contact_messages to authenticated;

create table if not exists public.contact_submission_limits (
  sender_email text primary key,
  first_attempt_at timestamptz not null default now(),
  last_attempt_at timestamptz not null default now(),
  attempt_count integer not null default 1
);

alter table public.contact_submission_limits enable row level security;

create or replace function public.submit_contact_message(
  p_sender_name text,
  p_sender_email text,
  p_subject text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := lower(btrim(p_sender_email));
  v_limit record;
  v_id uuid;
begin
  if char_length(btrim(p_sender_name)) not between 1 and 100
    or char_length(btrim(p_subject)) not between 1 and 160
    or char_length(p_message) not between 1 and 5000
    or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  then
    raise exception 'Invalid contact message';
  end if;

  select * into v_limit
  from public.contact_submission_limits
  where sender_email = v_email
  for update;

  if found and v_limit.last_attempt_at > now() - interval '30 seconds' then
    raise exception 'Please wait before sending another message';
  end if;

  if found and v_limit.first_attempt_at > now() - interval '1 hour' then
    if v_limit.attempt_count >= 10 then
      raise exception 'Submission limit reached';
    end if;
    update public.contact_submission_limits
      set last_attempt_at = now(), attempt_count = attempt_count + 1
      where sender_email = v_email;
  else
    insert into public.contact_submission_limits(sender_email, first_attempt_at, last_attempt_at, attempt_count)
    values (v_email, now(), now(), 1)
    on conflict (sender_email) do update
      set first_attempt_at = now(), last_attempt_at = now(), attempt_count = 1;
  end if;

  insert into public.contact_messages(sender_name, sender_email, subject, message)
  values (btrim(p_sender_name), v_email, btrim(p_subject), btrim(p_message))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_contact_message(text,text,text,text) from public;
grant execute on function public.submit_contact_message(text,text,text,text) to anon, authenticated;

create or replace function public.publish_project(p_project_id uuid)
returns public.projects
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_project public.projects;
begin
  if not public.is_admin() then raise exception 'Admin authorization required'; end if;
  update public.projects set status = 'published', updated_at = now()
  where id = p_project_id
  returning * into v_project;
  return v_project;
end;
$$;
revoke all on function public.publish_project(uuid) from public;
grant execute on function public.publish_project(uuid) to authenticated;

create or replace function public.get_public_portfolio_data()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.status = 'published' order by p.updated_at desc limit 1),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p) order by p.featured desc, p.display_order) , '[]'::jsonb) from public.projects p where p.status = 'published'),
    'skills', (select coalesce(jsonb_agg(to_jsonb(s) order by s.display_order) , '[]'::jsonb) from public.skills s where s.visible = true),
    'education', (select coalesce(jsonb_agg(to_jsonb(e) order by e.display_order, e.end_year desc) , '[]'::jsonb) from public.education e where e.visible = true),
    'experience', (select coalesce(jsonb_agg(to_jsonb(x) order by x.display_order) , '[]'::jsonb) from public.experience x where x.status = 'published'),
    'achievements', (select coalesce(jsonb_agg(to_jsonb(a) order by a.featured desc, a.display_order) , '[]'::jsonb) from public.achievements a where a.status = 'published'),
    'certifications', (select coalesce(jsonb_agg(to_jsonb(c) order by c.display_order) , '[]'::jsonb) from public.certifications c where c.status = 'published'),
    'social_links', (select coalesce(jsonb_agg(to_jsonb(sl) order by sl.display_order) , '[]'::jsonb) from public.social_links sl where sl.visible = true),
    'settings', (select coalesce(jsonb_object_agg(s.setting_key, s.setting_value) filter (where s.setting_key is not null), '{}'::jsonb) from public.website_settings s where s.public_visible = true)
  );
$$;
revoke all on function public.get_public_portfolio_data() from public;
grant execute on function public.get_public_portfolio_data() to anon, authenticated;

-- Public/private storage buckets
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-images','profile-images',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('project-images','project-images',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('certificates','certificates',true,10485760,array['image/jpeg','image/png','image/webp','application/pdf']),
  ('resumes','resumes',true,10485760,array['application/pdf']),
  ('portfolio-assets','portfolio-assets',true,10485760,array['image/jpeg','image/png','image/webp','image/svg+xml','application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read portfolio media" on storage.objects;
drop policy if exists "admin upload portfolio media" on storage.objects;
drop policy if exists "admin update portfolio media" on storage.objects;
drop policy if exists "admin delete portfolio media" on storage.objects;
create policy "public read portfolio media" on storage.objects for select using (
  bucket_id in ('profile-images','project-images','certificates','resumes','portfolio-assets')
);
create policy "admin upload portfolio media" on storage.objects for insert
  with check (bucket_id in ('profile-images','project-images','certificates','resumes','portfolio-assets') and public.is_admin());
create policy "admin update portfolio media" on storage.objects for update
  using (bucket_id in ('profile-images','project-images','certificates','resumes','portfolio-assets') and public.is_admin());
create policy "admin delete portfolio media" on storage.objects for delete
  using (bucket_id in ('profile-images','project-images','certificates','resumes','portfolio-assets') and public.is_admin());

do $$
declare v_table text;
begin
  foreach v_table in array array['profiles','projects','skills','education','experience','achievements','certifications','social_links','website_settings']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

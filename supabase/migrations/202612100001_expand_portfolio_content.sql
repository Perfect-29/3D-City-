alter table public.achievements
  add column if not exists content_type text not null default 'achievement';

alter table public.achievements
  drop constraint if exists achievements_content_type_check;
alter table public.achievements
  add constraint achievements_content_type_check
  check (content_type in ('achievement', 'workshop'));

alter table public.social_links
  add column if not exists category text not null default 'social';

alter table public.social_links
  drop constraint if exists social_links_category_check;
alter table public.social_links
  add constraint social_links_category_check
  check (category in ('social', 'coding'));

create table if not exists public.publications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  authors text,
  publisher text,
  publication_date date,
  description text,
  url text,
  doi text,
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publications_url_check check (url is null or url ~* '^https?://')
);

create index if not exists publications_status_order_idx
  on public.publications(status, display_order);

alter table public.publications enable row level security;

drop policy if exists "public read published publications" on public.publications;
drop policy if exists "admin manage publications" on public.publications;
create policy "public read published publications"
  on public.publications for select
  using (status = 'published');
create policy "admin manage publications"
  on public.publications for all
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists set_updated_at on public.publications;
create trigger set_updated_at
  before update on public.publications
  for each row execute function public.update_updated_at();

drop trigger if exists log_admin_activity on public.publications;
create trigger log_admin_activity
  after insert or update or delete on public.publications
  for each row execute function public.log_admin_activity();

revoke all on table public.publications from anon, authenticated;
grant select on table public.publications to anon, authenticated;
grant insert, update, delete on table public.publications to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'publications'
  ) then
    alter publication supabase_realtime add table public.publications;
  end if;
end;
$$;

create or replace function public.get_public_portfolio_data()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.status = 'published' order by p.updated_at desc limit 1),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p) order by p.featured desc, p.display_order), '[]'::jsonb) from public.projects p where p.status = 'published'),
    'skills', (select coalesce(jsonb_agg(to_jsonb(s) order by s.display_order), '[]'::jsonb) from public.skills s where s.visible = true),
    'education', (select coalesce(jsonb_agg(to_jsonb(e) order by e.display_order, e.end_year desc), '[]'::jsonb) from public.education e where e.visible = true),
    'experience', (select coalesce(jsonb_agg(to_jsonb(x) order by x.display_order), '[]'::jsonb) from public.experience x where x.status = 'published'),
    'achievements', (select coalesce(jsonb_agg(to_jsonb(a) order by a.featured desc, a.display_order), '[]'::jsonb) from public.achievements a where a.status = 'published' and a.content_type = 'achievement'),
    'workshops', (select coalesce(jsonb_agg(to_jsonb(a) order by a.featured desc, a.display_order), '[]'::jsonb) from public.achievements a where a.status = 'published' and a.content_type = 'workshop'),
    'certifications', (select coalesce(jsonb_agg(to_jsonb(c) order by c.display_order), '[]'::jsonb) from public.certifications c where c.status = 'published'),
    'publications', (select coalesce(jsonb_agg(to_jsonb(p) order by p.featured desc, p.display_order), '[]'::jsonb) from public.publications p where p.status = 'published'),
    'social_links', (select coalesce(jsonb_agg(to_jsonb(sl) order by sl.display_order), '[]'::jsonb) from public.social_links sl where sl.visible = true and sl.category = 'social'),
    'coding_profiles', (select coalesce(jsonb_agg(to_jsonb(sl) order by sl.display_order), '[]'::jsonb) from public.social_links sl where sl.visible = true and sl.category = 'coding'),
    'settings', (select coalesce(jsonb_object_agg(s.setting_key, s.setting_value) filter (where s.setting_key is not null), '{}'::jsonb) from public.website_settings s where s.public_visible = true)
  );
$$;

revoke all on function public.get_public_portfolio_data() from public;
grant execute on function public.get_public_portfolio_data() to anon, authenticated;

-- Demo-safe seed data. Replace or remove placeholders before publishing.
insert into public.profiles (
  full_name, initials, professional_title, academic_background,
  short_introduction, headline, subtitle, location, status
)
select
  'ROKITH S',
  'RS',
  'FULL STACK DEVELOPER',
  'B.Tech Artificial Intelligence and Data Science',
  'Full stack developer and AI and Data Science student.',
  'FULL STACK DEVELOPER',
  'Turning ideas into powerful digital experiences.',
  'India',
  'published'
where not exists (select 1 from public.profiles);

insert into public.website_settings(setting_key, setting_value, public_visible)
values
  ('site_title', '"ROKITH S - Full Stack Developer"', true),
  ('theme', '"dark"', true),
  ('maintenance_mode', 'false', true)
on conflict (setting_key) do nothing;

-- Demo project is a draft and is never public until explicitly published.
insert into public.projects(title, slug, description, category, status, featured)
select 'Demo Project Concept', 'demo-project-concept',
       'Replace this clearly marked demo with verified portfolio work.',
       'Demo', 'draft', false
where not exists (select 1 from public.projects where slug = 'demo-project-concept');

revoke select on table public.profiles from anon;
drop policy if exists "public read published profiles" on public.profiles;

create or replace function public.get_public_portfolio_data()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'profile', (
      select jsonb_build_object(
        'full_name', p.full_name,
        'initials', p.initials,
        'professional_title', p.professional_title,
        'academic_background', p.academic_background,
        'short_introduction', p.short_introduction,
        'headline', p.headline,
        'subtitle', p.subtitle,
        'about', p.about,
        'career_objective', p.career_objective,
        'location', p.location,
        'email', p.email,
        'profile_image', p.profile_image,
        'profile_background_image', p.profile_background_image,
        'resume_url', p.resume_url,
        'resume_filename', p.resume_filename,
        'specialties', p.specialties
      )
      from public.profiles p
      where p.status = 'published'
      order by p.updated_at desc
      limit 1
    ),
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

-- Explicit table grants complement RLS; they do not bypass its policies.
grant usage on schema public to anon, authenticated;

revoke all on table
  public.profiles,
  public.projects,
  public.skills,
  public.education,
  public.experience,
  public.achievements,
  public.certifications,
  public.social_links,
  public.website_settings
from anon, authenticated;

grant select on table
  public.profiles,
  public.projects,
  public.skills,
  public.education,
  public.experience,
  public.achievements,
  public.certifications,
  public.social_links,
  public.website_settings
to anon, authenticated;

grant insert, update, delete on table
  public.profiles,
  public.projects,
  public.skills,
  public.education,
  public.experience,
  public.achievements,
  public.certifications,
  public.social_links,
  public.website_settings
to authenticated;

revoke all on table public.admin_users from anon, authenticated;
grant select on table public.admin_users to authenticated;

revoke all on table public.activity_logs from anon, authenticated;
grant select on table public.activity_logs to authenticated;

revoke all on table public.contact_submission_limits from anon, authenticated;

revoke all on function public.update_updated_at() from public, anon, authenticated;
revoke all on function public.log_admin_activity() from public, anon, authenticated;

create index if not exists profiles_status_updated_at_idx
  on public.profiles(status, updated_at desc);

-- projects.slug already has a unique-constraint index; this duplicate is unnecessary.
-- Rollback if needed: create index if not exists projects_slug_idx on public.projects(slug).
drop index if exists public.projects_slug_idx;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-media', 'profile-media', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('project-media', 'project-media', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('achievement-media', 'achievement-media', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('certification-media', 'certification-media', true, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('portfolio-documents', 'portfolio-documents', true, 10485760, array['application/pdf'])
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

revoke all on table storage.objects from anon, authenticated;
grant usage on schema storage to anon, authenticated;
grant select on table storage.objects to anon, authenticated;
grant insert, update, delete on table storage.objects to authenticated;

drop policy if exists "public read portfolio media" on storage.objects;
drop policy if exists "admin upload portfolio media" on storage.objects;
drop policy if exists "admin update portfolio media" on storage.objects;
drop policy if exists "admin delete portfolio media" on storage.objects;

create policy "public read portfolio media" on storage.objects for select using (
  bucket_id in (
    'profile-media', 'project-media', 'achievement-media',
    'certification-media', 'portfolio-documents',
    'profile-images', 'project-images', 'certificates', 'resumes', 'portfolio-assets'
  )
);
create policy "admin upload portfolio media" on storage.objects for insert
  with check (
    bucket_id in (
      'profile-media', 'project-media', 'achievement-media',
      'certification-media', 'portfolio-documents',
      'profile-images', 'project-images', 'certificates', 'resumes', 'portfolio-assets'
    )
    and public.is_admin()
  );
create policy "admin update portfolio media" on storage.objects for update
  using (
    bucket_id in (
      'profile-media', 'project-media', 'achievement-media',
      'certification-media', 'portfolio-documents',
      'profile-images', 'project-images', 'certificates', 'resumes', 'portfolio-assets'
    )
    and public.is_admin()
  )
  with check (
    bucket_id in (
      'profile-media', 'project-media', 'achievement-media',
      'certification-media', 'portfolio-documents',
      'profile-images', 'project-images', 'certificates', 'resumes', 'portfolio-assets'
    )
    and public.is_admin()
  );
create policy "admin delete portfolio media" on storage.objects for delete
  using (
    bucket_id in (
      'profile-media', 'project-media', 'achievement-media',
      'certification-media', 'portfolio-documents',
      'profile-images', 'project-images', 'certificates', 'resumes', 'portfolio-assets'
    )
    and public.is_admin()
  );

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

  perform pg_advisory_xact_lock(hashtextextended(v_email, 0));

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

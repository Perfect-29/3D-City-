alter table public.social_links
  drop constraint if exists social_links_url_check;

alter table public.social_links
  add constraint social_links_url_check
  check (
    url ~* '^https?://'
    or lower(platform) = 'email'
    or (
      lower(platform) = 'phone'
      and url ~ '^tel:[+][1-9][0-9]{7,14}$'
    )
  );

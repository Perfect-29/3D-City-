# Supabase setup and operations

The app's current model stores hero and About content on `profiles` and settings in `website_settings`; these are intentionally retained rather than duplicated as separate `hero_sections` or `site_settings` tables. Internships reuse `experience`, workshops reuse `achievements`, and coding profiles reuse `social_links`. Publications use the additive `publications` table. Social links use the existing protected `social_links` table; the contact-protocol migration permits validated `tel:` links for optional phone contacts. The migration history is in `supabase/migrations/`.

## Safe workflow

1. Configure `.env` with the public Supabase URL and publishable/anon key. Never put a service-role or secret key in Vite variables.
2. Authenticate and link the CLI once:

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
```

3. Check project linkage and migration history, then preview changes:

```powershell
npm run supabase:migrations
npm run supabase:dry-run
```

4. Review the dry-run output and SQL before deployment. The CMS expansion migration adds publication records, type/category discriminators, RLS policies, and realtime support without removing or rewriting existing content. After approval, deploy pending migrations:

```powershell
npm run supabase:deploy
```

5. Run checks:

```powershell
npm run test:project
npm run build
npm run supabase:lint
npm run test:supabase
npm run test:supabase:db
```

`npm run test:supabase:auth` and authenticated storage upload/delete checks require `SUPABASE_TEST_ADMIN_EMAIL` and `SUPABASE_TEST_ADMIN_PASSWORD` in the process environment. The test scripts never print those values. Database tests run in a transaction and roll back their fixtures. The storage test creates uniquely named temporary objects and removes them.

## Initial owner setup

1. In Supabase, open Authentication > Users > Add user.
2. Create your administrator account with a strong private password.
3. Copy the generated user UUID.
4. For a different project, update `supabase/bootstrap_first_admin.sql` with that user UUID and email, then execute it from the SQL Editor or an authenticated database-admin session. For the linked project, the existing owner is already configured.

This script must be executed from the SQL Editor or an authenticated database administrative session. The website has no public admin registration or admin-grant endpoint.

## 4. Authentication URL configuration

In Supabase Authentication > URL Configuration:

- Site URL: `http://127.0.0.1:5173`
- Redirect URLs: `http://127.0.0.1:5173/admin`, `http://localhost:5173/admin`
- For production, add the deployed portfolio origin and `/admin` redirect.

Enable email/password authentication. Do not commit passwords.

## Storage

New uploads use:

- `profile-media`
- `project-media`
- `achievement-media`
- `certification-media`
- `portfolio-documents`

Published portfolio media, including the public resume, is readable publicly. Upload, update, and delete operations require an active row in `admin_users`. Existing buckets (`profile-images`, `project-images`, `certificates`, `resumes`, and `portfolio-assets`) are retained with their policies to preserve previously stored media.

## 6. Realtime

The migration adds portfolio content tables, including `publications`, to the `supabase_realtime` publication. The public hook also refetches after mutations and whenever a subscribed table changes; admin lists share that change signal and reload without opening duplicate channels.

## 7. Security notes

- Public portfolio data is exposed only through published or visible RLS conditions.
- Contact messages are not selectable or writable directly by anon users.
- Contact submissions use `submit_contact_message` with basic validation and email-based limits.
- `is_admin()` checks `auth.uid()` against an active `admin_users` row; admins can read only their own `admin_users` row.
- The service-role key must remain server-side and is not needed by this frontend.

The application has no separate `hero_sections` or `site_settings` table: the hero fields are stored on `profiles`, and settings are stored in `website_settings`. Keep this mapping unless the application is deliberately refactored to use a normalized schema.

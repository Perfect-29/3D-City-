# Supabase Setup

## Prerequisites

- Supabase project
- Node.js 20.19+ or 22.12+
- Docker Desktop or Podman for local Supabase validation

## 1. Configure environment variables

Copy `.env.example` to `.env`:

```powershell
Set-Location "D:\portfolio rokith"
Copy-Item .env.example .env
notepad .env
```

Set only the public Supabase values:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<public-anon-key>
```

Do not add `SUPABASE_SERVICE_ROLE_KEY` or a secret key to Vite environment variables.

## 2. Apply migrations automatically

The Supabase CLI is authenticated and linked to this project's `project-ref` in `supabase/.temp/project-ref`. To link a different project, run:

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
```

Inspect the remote migration history and preview pending SQL before deployment. The CMS content expansion is additive: it adds a publications table and type/category columns while retaining existing records and tables.

The additive `202612100003_protect_public_profile_phone.sql` migration revokes direct anonymous reads of profile rows and removes the private phone field from the public portfolio RPC. Review and approve it before applying; this repository does not apply migrations automatically.

```powershell
npm run supabase:migrations
npm run supabase:dry-run
```

After reviewing and approving the changes, apply all pending migrations in order:

```powershell
npm run supabase:deploy
```

The deployment command is `npx supabase db push --remote`. It applies migrations only; it does not seed production data. Migrations are forward-only and preserve the deployed `202612070001` history.

## 3. Project validation

```powershell
npm install
npm run test:project
npm run build
npm run supabase:lint
npm run test:supabase
npm run test:supabase:db
```

`npm run test:supabase:auth` and Storage upload/delete checks require `SUPABASE_TEST_ADMIN_EMAIL` and `SUPABASE_TEST_ADMIN_PASSWORD` in the process environment. Do not save an admin password or service-role key in Vite variables. Database tests roll back their SQL fixtures; Storage tests clean up uniquely named test objects.

To run the current project migration commands directly:

```powershell
npx supabase db push --remote
npx supabase migration list --remote
npx supabase db lint --remote --schema public --fail-on error
```

For a first-time development database only, use `supabase/seed.sql` after reviewing its demo rows. Do not seed an existing production database without approval.

### Rollback guidance

The new migrations do not drop application tables or delete rows. Migration `202612080002` removes only the duplicate non-unique `projects_slug_idx`; its rollback is the `CREATE INDEX` statement documented beside the change. It also replaces Storage policies and adds buckets while retaining the legacy buckets and objects. If rolling back the frontend, keep the new buckets and restore the prior policy definitions with a forward migration; do not delete buckets that may contain files. Do not use `supabase migration down` or reset a production database as a rollback strategy. Take a Supabase backup before any future data-destructive migration.

## 4. Authentication

For a new project, create the administrator Auth user in Supabase, then edit and run `supabase/bootstrap_first_admin.sql` with that user UUID and email. The website does not support public admin registration.

Configure URL settings:

- Site URL: `http://127.0.0.1:5173`
- Redirect URL: `http://127.0.0.1:5173/admin`

For deployed production, replace these origins with the deployed HTTPS origin.

## 5. Storage

New uploads use and protect:

- `profile-media`
- `project-media`
- `achievement-media`
- `certification-media`
- `portfolio-documents`

Public portfolio media and the public resume can be read anonymously. Upload, update, and delete operations require an active `admin_users` row. Legacy buckets remain in place so existing URLs continue to work.

The current data model stores hero fields on `profiles` and settings in `website_settings`; no duplicate `hero_sections` or `site_settings` tables are created.

Internships reuse `experience`, workshops reuse `achievements`, and coding profiles reuse `social_links`. `publications` has a dedicated table with admin-only writes and public reads restricted to published rows. Apply the migration before using these new CMS routes.

## 6. Realtime

Published portfolio tables are added to `supabase_realtime`. The frontend also refetches after mount and when table changes are received.

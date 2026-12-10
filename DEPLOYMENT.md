# Deployment

## Local development

```powershell
Set-Location "D:\portfolio rokith"
npm install
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/` and `http://127.0.0.1:5173/admin`.

## Production build

```powershell
Set-Location "D:\portfolio rokith"
npm run build
npm run preview -- --host 127.0.0.1
```

Deploy the `dist` directory as a static Vite application. Configure redirect/rewrites for all routes to `index.html`.

## Environment variables

Set these in the hosting platform:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<public-anon-key>
```

Do not set the Supabase service-role key in Vercel, Netlify, GitHub Pages, or any frontend deployment variable.

## Supabase

Set the project URL and publishable/anon key in the hosting environment. Keep service-role and secret keys server-side.

Review and deploy database migrations with the linked Supabase CLI:

```powershell
npm run supabase:migrations
npm run supabase:dry-run
# Review pending SQL and approve it before deploying.
npm run supabase:deploy
```

Run safe checks before a release:

```powershell
npm run test:project
npm run build
npm run test:supabase
```

Configure Supabase Authentication redirect URLs to the production origin. See [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) for the full backend workflow.

## Vercel

Build command: `npm run build`

Output directory: `dist`

Install command: `npm install`. The committed `vercel.json` rewrites client routes to the Vite entry point.

## Netlify

Build command: `npm run build`

Publish directory: `dist`

The committed `public/_redirects` file is copied into `dist` and rewrites client routes to `/index.html`.

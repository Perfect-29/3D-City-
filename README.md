# ROKITH S — Creative Developer Portfolio

A React 19 + Vite portfolio with a floating-glass Three.js environment, GSAP/ScrollTrigger motion, Lenis scrolling, responsive editorial sections, and a Supabase CMS.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```bash
npm install
npm run dev
```

Configure `.env` from `.env.example` with the Supabase project URL and public anon/publishable key. Never put a service-role key in the browser application. Create and preview a production build with `npm run build` and `npm run preview`.

## Supabase CMS

Follow the preview-and-approval workflow in [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) before deploying migrations. Review `npm run supabase:dry-run` before `npm run supabase:deploy`; `npm run validate` runs the project validation workflow.

Public content is loaded from Supabase and updated through Realtime. Only published projects, profile media, and project images appear publicly. The project gallery and image archive do not use sample project content.

The Projects admin editor supports the brief, problem, research, wireframes, visual design, iterations, final result, screenshots, and technical decisions. Add wireframe and screenshot image URLs one per line. These details plus a live demo and GitHub URL are required to publish a project. The case-study columns are added by `202612090001_project_case_study_fields.sql`.

`/admin` is the login screen. Management routes require an authenticated user with an active `admin_users` row. Contact submissions are stored through the rate-limited `submit_contact_message` RPC and are visible only to authorized admins.

## Quality checks

```bash
npm test
npm run build
```

Keep profile, project, education, experience, and contact details accurate. Missing published media and case-study sections are intentionally omitted or shown as empty states rather than replaced with invented content.

## Deploy

Use the default Vite build command `npm run build` and output directory `dist` on Vercel or Netlify. The app uses React Router for `/admin` routes, so direct route access requires the SPA rewrites included in `vercel.json` and `public/_redirects`.

# Portfolio Upgrade Plan

Implementation starts only after this plan is approved. No application code or migration work is included in this phase.

## Phase 1 - Audit and plan

Status: complete.

Deliverables:

- `UPGRADE_AUDIT.md`
- `UPGRADE_PLAN.md`
- Baseline test and build results recorded

## Phase 2 - Shared foundations

Likely files:

- `src/styles.css`
- `src/hooks/usePortfolioData.js`
- `src/services/portfolioService.js`
- `src/App.jsx`
- small shared utility/component files if needed

Work:

- Consolidate the active public design tokens and remove or isolate the conflicting legacy public CSS.
- Preserve the existing public and admin route shells.
- Normalize Supabase-to-public profile, skill, project, timeline, and settings fields.
- Add safe image URL, alt text, fallback, and aspect-ratio helpers.
- Keep `src/lib/supabase.js` as the sole client configuration.

Acceptance:

- Existing fallback behavior remains intact.
- Public and admin CSS can be distinguished and reduced-motion styles remain effective.
- No added dependency or secret handling.

## Phase 3 - Public experience

Likely files:

- `src/App.jsx`
- `src/HeroScene.jsx` only for narrow verified fixes
- `src/InteractionEffects.jsx`
- `src/PublicScroll.jsx`
- `src/styles.css`

Work:

- Preserve all public copy and information architecture.
- Improve Hero image treatment and cinematic entrance.
- Improve editorial spacing and reveal rhythms.
- Render live skills instead of hard-coded public skill groups.
- Preserve and improve project dialog and timeline rhythm.
- Add project image error and dimension/aspect-ratio handling.
- Improve mobile nav and interaction behavior.
- Keep Three.js and Lenis lifecycles separate and scoped.

Acceptance:

- Existing public content remains readable and accessible.
- All major animations honor reduced motion.
- Public route transitions clean up GSAP, ScrollTrigger, Lenis, listeners, and RAF work.
- Three.js remains lazy and no Three.js chunk is loaded on admin routes.

## Phase 4 - Admin and Hero Image Studio

Likely files:

- `src/main.jsx`
- `src/admin/AdminLayout.jsx`
- `src/admin/AdminRoute.jsx`
- `src/admin/pages/HeroImageStudio.jsx`
- `src/admin/pages/ProfileAdmin.jsx`
- `src/styles.css`

Work:

- Add protected `/admin/hero-image-studio`.
- Add sidebar navigation and route allowlist.
- Reuse `profile-media`.
- Implement drag-and-drop and browse/replace controls.
- Validate type and size before creating previews or uploading.
- Add local preview metadata and fit/position/radius controls.
- Add preview modal, remove confirmation, draft save, publish confirmation, and live status/error states.
- Store draft/published studio metadata in `website_settings.hero_image_studio` if the existing JSON model proves sufficient.
- Keep profile image management compatibility while avoiding duplicate hero publishing surfaces.
- Improve modal, sidebar, focus, and table behavior.

Acceptance:

- Unauthorized users cannot open the Studio.
- Local and remote preview/error states remain distinct.
- Save never publishes without explicit publish confirmation.
- Remove is confirmed and removes or clears the correct draft/live references safely.
- Published settings appear in the public Hero.

## Phase 5 - Supabase and content integrity

Likely files:

- Existing migration or service files only if live requirements prove necessary
- `scripts/supabase_schema.test.mjs`
- `supabase/tests/rls_test.sql`

Work:

- Prefer existing `profiles.profile_background_image` and `website_settings.hero_image_studio`.
- Add a forward-only migration only for a confirmed missing field or index.
- Never alter, delete, or reset existing content as part of implementation.
- Update schema invariants for intentional source changes.
- Add tests for Studio state and public live mapping if implementation adds behavior.

Acceptance:

- RLS, active-admin authorization, and Storage policies remain unchanged unless an issue is found.
- No service-role key or secret is introduced.
- Project tests pass with the intentional invariant changes only.

## Phase 6 - Validation and delivery

Commands:

```bash
npm ci
npm run test:project
npm run build
```

Additional tests only when configured:

```bash
npm run test:supabase:connection
npm run test:supabase:auth
npm run test:supabase:storage
npm run test:supabase:realtime
npm run supabase:migrations
npm run supabase:dry-run
```

Manual checks:

- Public route load and fallback behavior
- Protected admin login and unauthorized redirects
- Studio select, drag/drop, preview, validation, replace, save, publish, remove, and live refresh
- Existing profile, project, skill, timeline, certification, resume, social, settings, and message behavior
- Mobile navigation and layouts from 320 px upward
- Keyboard focus, dialog escape, reduced motion, and touch interaction
- Secret scan and production asset inspection

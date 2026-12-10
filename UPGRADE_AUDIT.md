# Portfolio Upgrade Audit

## Scope and baseline

This audit covers the React/Vite public portfolio, protected admin CMS, Supabase schema and policies, media storage, scripts, SEO, assets, responsive CSS, and existing motion behavior.

Baseline validation completed before implementation:

- `npm run test:project`: 11 tests passed.
- `npm run build`: passed. Vite reported a 522.47 kB lazy HeroScene chunk and a 717.84 kB main chunk.
- The existing development server returned HTTP 200 at `127.0.0.1:5173`.

No application code or database content was changed during this audit.

## Architecture

### Public application

- `src/main.jsx` owns routing, `PortfolioProvider`, `InteractionEffects`, and public-only `PublicScroll`.
- `/` renders `src/App.jsx`; unmatched routes also render the public app.
- `src/App.jsx` contains the navigation, preloader, Hero, About, Work, Skills, Education/Experience, Contact, Footer, GSAP reveals, and lazy-loaded `HeroScene`.
- `src/HeroScene.jsx` creates a Three.js wireframe sphere with visibility, pointer, resize, ticker, renderer, and geometry lifecycles.
- `src/InteractionEffects.jsx` creates pointer trails, a custom cursor, and touch ripples.
- `src/PublicScroll.jsx` creates Lenis only outside `/admin` routes and integrates it with GSAP/ScrollTrigger.

### Data flow

- `src/lib/supabase.js` is the only Supabase client factory.
- `src/lib/supabaseClient.js` is a re-export and preserves the single-client requirement.
- `src/context/PortfolioContext.jsx` exposes shared portfolio state.
- `src/hooks/usePortfolioData.js` loads the public RPC, maps database rows to UI models, uses truthful empty states instead of sample portfolio content, and refreshes the shared public/admin state through Realtime.
- `src/services/portfolioService.js` owns public RPC reads and Realtime subscriptions.
- `src/services/contactService.js` submits contact messages through `submit_contact_message`.
- Portfolio profile, projects, skills, education, experience, achievements, workshops, certifications, publications, social links, coding profiles, and public settings are sourced from Supabase.

### Admin application

- `/admin` is the login route.
- `/admin/dashboard`, profile, about, projects, skills, education, experience, internships, achievements, workshops, certifications, publications, social links, coding profiles, resume, messages, and website settings are protected by `AdminRoute`.
- `AdminRoute` verifies both the authenticated session and an active `admin_users` row.
- `AdminLayout` provides desktop/mobile navigation and logout.
- `ProfileAdmin`, `ProjectsAdmin`, `GenericAdmin`, and `HeroImageStudio` contain profile, image, project, document, and CRUD workflows.

### Supabase

Existing migrations define profiles, projects, skills, education, experience, achievements, certifications, publications, social/coding links, messages, settings, activity logs, submission limits, RLS, the `is_admin` function, public RPC reads, contact submission validation/rate limiting, publishing helpers, and Realtime publication. Internships reuse `experience`; workshops reuse `achievements` with a type discriminator.

Storage migrations define public buckets for profile, project, achievement, certification, and document media. The completion migration includes:

- `profile-media`
- `project-media`
- `achievement-media`
- `certification-media`
- `portfolio-documents`

RLS and table/storage grants restrict writes to active admins. Public reads use published or visible records.

## Strengths

- Clear route separation and protected admin authorization.
- Existing Supabase singleton, active-admin checks, RLS, and browser-safe anon-key model.
- Strong preservation of the Three.js scene lifecycle and public-only Lenis behavior.
- Existing project dialog keyboard handling and focus restoration.
- Existing reduced-motion branches in preload, Lenis, Three.js, and interaction effects.
- Existing contact fallback email behavior and server-side rate limiting.
- Empty states for missing published content and shared portfolio context.
- Existing source invariant tests cover security, storage, auth, motion, and image publishing paths.
- Responsive public and admin breakpoints already exist.

## Weaknesses and risks

### Required implementation gaps

1. **Hero Image Studio is implemented.** The protected management page uses the existing profile-media bucket, draft/published settings, and profile background field. The standalone background uploader has been removed from Profile so the public hero image has one management surface.
2. **Public sections need a controlled visual upgrade.** The current public implementation is polished but its CSS contains a large legacy public system beside the active `portfolio-*` system, increasing maintenance and specificity risk.
3. **Skills are disconnected from live data.** `Skills` uses a hard-coded `skillGroups` array rather than `usePortfolio().skills`.
4. **Education and experience have partial fallback behavior.** Public rendering is driven from mixed database/fallback fields and should be normalized with a shared mapping helper.
5. **Project images lack error, dimension, and image-state handling.** The `img` element has lazy loading and alt text but no dimensions/aspect-ratio reservation or robust error fallback.
6. **Mobile and reduced-motion behavior need visual verification.** Breakpoints exist, but the hero and interaction canvas overlap/opacity need browser verification.

### Maintainability risks

- `src/App.jsx` is a large single file containing navigation, all public sections, dialogs, motion, and contact logic.
- `src/styles.css` contains overlapping legacy `.hero`, `.section-heading`, `.project-*`, and active `.portfolio-*` blocks. It also has very large override sections and hard-coded values.
- `Main.java` appears in `supabase/migrations/` despite not being SQL and not belonging in the migration directory.
- Baseline bundle warnings indicate both the Three.js chunk and main chunk are above Vite's 500 kB advisory threshold.
- The public app mounts `InteractionEffects` globally, including on admin routes, so canvas/cursor/listeners are not currently public-route restricted. This should be audited and likely moved behind public routing.
- `PublicScroll` and public GSAP ScrollTriggers are split between components; cleanup appears present but should be tested for route transitions.

### Supabase and content risks

- Hero image changes use the draft-and-explicit-publish Studio workflow backed by existing `profiles.profile_background_image` and `website_settings.hero_image_studio`; live Supabase writes still require verification against the connected project.
- Several fallback fields and README instructions still describe placeholder concepts. These must not be replaced with invented claims.
- `ProfileAdmin` can update profile fields and publish `"Changes saved and published."` directly; save/publish semantics vary across admin pages.
- Project titles and concept descriptions do not currently prove real work; presentation must remain clearly identified unless accurate content replaces placeholders.
- Admin modals need consistent focus trapping, Escape handling, backdrop behavior, and keyboard return focus.
- Generic message delete is exposed even though read-only mode does not guard delete actions.
- Social-row deletion uses direct mutations outside shared status/error handling.
- Database migrations should not be changed retrospectively. A new non-destructive migration is only required if Studio metadata or SEO fields need a schema-safe extension.

### SEO and media risks

- Static metadata in `index.html` is useful but canonical URL is absent.
- No route-level document metadata update is currently implemented.
- Hero background and project images need dimension/aspect-ratio strategy and graceful error states.
- Google font preconnect and external font loading add render/network dependencies.

## Security and secret audit

- No frontend service-role key is referenced in the inspected source or schema test allowlist.
- Supabase uses public environment variables and a browser-safe anon/publishable key.
- Contact submission server-side validation and rate limiting are present.
- Storage and table writes are protected by RLS and active-admin checks.
- The code does not log auth tokens, passwords, contact form payloads, or private URLs.

No secret values were printed during the audit.

## Required versus optional work

### Required

- Create `UPGRADE_AUDIT.md` and a reviewable implementation plan.
- Preserve the Three.js sphere, GSAP ticker lifecycle, Lenis public-only behavior, auth, RLS, fallback data flow, and existing content model.
- Add a dedicated Hero Image Studio with local preview, validation, draft metadata, positioning/fitting/radius controls, preview modal, remove confirmation, save, publish confirmation, and live publishing.
- Reduce public CSS duplication and improve the existing public editorial system.
- Normalize live Supabase skills, projects, timeline, profile, and settings data.
- Improve project image states and accessibility.
- Improve public/admin focus, keyboard, touch, and reduced-motion behavior.
- Add invariant tests for any intentional Studio or source changes.
- Run project tests and production build after implementation.

### Optional

- SEO title, description, canonical URL, and social metadata controls may use existing `website_settings` only after schema/content review.
- Media optimization metadata may be stored as JSON in `website_settings.hero_image_studio`.
- Activity log and content completeness improvements may reuse `activity_logs` and existing rows.
- Live analytics are optional and should not be added without an existing safe server-side or documented source.
- New dependencies are not currently necessary; the existing React, GSAP, Lenis, and Three.js stack should remain the baseline.

## Recommended smallest safe change set

1. Introduce shared style tokens and a single public section/component structure while leaving database behavior untouched.
2. Extract public section components from `App.jsx` only as needed, preserving route and provider behavior.
3. Add shared image helpers and normalized portfolio settings mapping.
4. Add `HeroImageStudio.jsx` and a protected route, reusing `profile-media`, `profiles.profile_background_image`, and `website_settings.hero_image_studio`.
5. Make the Studio the only hero-image management surface, keeping existing profile uploads removed or delegated to it.
6. Improve public Work, Skills, timeline, dialog, and mobile presentation using existing data models.
7. Add/adjust source invariant tests; do not weaken existing tests.
8. Require no migration unless live testing proves the existing profile/settings model cannot support a required Studio state.

## Acceptance criteria

- Public `/` renders without console/runtime errors and retains existing copy and navigation.
- `/admin` remains protected and unauthorized sessions cannot enter admin routes.
- The Three.js wireframe scene remains lazy and disposes of renderer and geometry on unmount.
- Lenis remains disabled on all `/admin` routes and when reduced motion is requested.
- The Studio validates JPG/JPEG, PNG, and WEBP up to 5 MB and supports local preview and object positioning/fitting/radius.
- Saving creates or updates a draft; publishing explicitly updates the live hero image and settings.
- Remove requires confirmation and safely handles local, draft, and published states.
- Published hero settings update the live public Hero through existing shared context and Realtime behavior.
- The centrally managed hero image appears publicly only in the Hero and About frames; the 3D museum uses project imagery only.
- An initial page entry resets scroll restoration and Lenis/ScrollTrigger to the Hero before the loader fades, without affecting later in-page navigation.
- Project and profile images have accessible alt text, dimensions/aspect-ratio treatment, lazy loading where appropriate, and fallback states.
- Mobile widths down to 320 px and keyboard focus/reduced-motion modes are usable.
- Project tests pass and `npm run build` completes without introducing runtime or secret regressions.

## Digital museum implementation assessment

The museum is a separate fixed Three.js environment, not a replacement scene. It consumes real project records and their project imagery, but not the centrally managed Hero image. A single museum canvas uses the existing Three.js dependency, ScrollTrigger room triggers, raycasting for project frames, instanced-style particle rendering, light transitions, and resource cleanup.

New implementation risks to validate:

- ScrollTrigger camera updates must remain stable on route changes and unmount.
- Raycasting must not capture navigation or form interaction.
- External project image URLs must fail gracefully to fallback textures.
- Mobile WebGL should reduce geometry, particle count, shadows, and pixel ratio.
- The fixed museum canvas must remain behind readable section backgrounds.

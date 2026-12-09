# Upgrade Change Log

## Implemented

- Added a protected `/admin/hero-image-studio` route and Studio sidebar navigation.
- Added the dedicated Hero Image Studio for drag/drop, browse, replace, validation, preview, metadata, fit, position, radius, draft save, publish, and confirmed removal.
- Connected Studio `published` settings to shared portfolio profile data and the live public Hero.
- Kept Hero Image Studio media in the existing `profile-media` bucket and `website_settings.hero_image_studio` JSON setting model.
- Mapped live Supabase skills into public skill groups with fallback groups retained.
- Added project image lazy-loading dimensions and image failure fallback behavior.
- Scoped interaction effects away from admin routes.
- Added source invariants for the protected Studio route and live Hero setting mapping.
- Added the lazy immersive museum environment with six scroll-camera room zones.
- Added Three.js architectural walls, floor, ceiling, spotlights, particles, and live exhibition frames.
- Connected exhibition-frame clicks to existing project detail dialogs.
- Added museum room HUD, mobile simplification, and WebGL fallback styling.

## Modified files

- `src/main.jsx`
- `src/App.jsx`
- `src/hooks/usePortfolioData.js`
- `src/styles.css`
- `src/museum/MuseumEnvironment.jsx` (created)
- `src/museum/GalleryRoom.jsx` (created)
- `src/admin/AdminLayout.jsx`
- `src/admin/AdminRoute.jsx`
- `src/admin/pages/HeroImageStudio.jsx` (created)
- `scripts/supabase_schema.test.mjs`
- `UPGRADE_AUDIT.md`
- `UPGRADE_PLAN.md`
- `UPGRADE_CHANGELOG.md` (created)

## Not changed

- No Supabase migration was added because the existing `profiles.profile_background_image` and `website_settings` model is sufficient.
- No database rows or Storage objects were deleted.
- No frontend secrets or service-role credentials were added.
- `HeroScene.jsx` was not replaced or altered.

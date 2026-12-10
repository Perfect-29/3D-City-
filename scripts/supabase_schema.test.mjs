import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  getVisiblePortfolioSections,
  isPortfolioSectionEnabled,
  PORTFOLIO_SECTIONS,
  SECTION_VISIBILITY_SETTING_KEY,
} from "../src/config/portfolioSections.js";
import {
  getSocialLinkHref,
  normalizeSocialLink,
} from "../src/utils/socialLinks.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationDir = path.join(root, "supabase", "migrations");
const migrations = (await readdir(migrationDir))
  .filter((name) => name.endsWith(".sql"))
  .sort();
const sql = await Promise.all(
  migrations.map((name) => readFile(path.join(migrationDir, name), "utf8")),
);
const fullSql = sql.join("\n");
const completionMigration = await readFile(
  path.join(migrationDir, "202612080002_backend_permissions_storage.sql"),
  "utf8",
);
const anonAdminCheckMigration = await readFile(
  path.join(migrationDir, "202612080003_is_admin_anon_execute.sql"),
  "utf8",
);

test("migration filenames are unique and chronologically sorted", () => {
  const versions = migrations.map((name) => name.match(/^(\d{12})_/));
  assert.ok(versions.every(Boolean), "Every migration must have a 12-digit version.");
  assert.equal(new Set(versions.map((match) => match[1])).size, migrations.length);
  assert.deepEqual(migrations, [...migrations].sort());
});

test("portfolio visibility has thirteen stable keys and defaults new settings to visible", () => {
  assert.equal(PORTFOLIO_SECTIONS.length, 13);
  assert.equal(new Set(PORTFOLIO_SECTIONS.map(({ key }) => key)).size, 13);
  assert.equal(SECTION_VISIBILITY_SETTING_KEY, "portfolio_section_visibility");
  assert.equal(isPortfolioSectionEnabled({}, "projects"), true);
  const visibility = Object.fromEntries(PORTFOLIO_SECTIONS.map(({ key }) => [key, true]));
  visibility.projects = false;
  assert.equal(isPortfolioSectionEnabled({ [SECTION_VISIBILITY_SETTING_KEY]: visibility }, "projects"), false);
  assert.equal(getVisiblePortfolioSections({ [SECTION_VISIBILITY_SETTING_KEY]: visibility }).some(({ key }) => key === "projects"), false);
  assert.equal(getVisiblePortfolioSections({ [SECTION_VISIBILITY_SETTING_KEY]: visibility }).length, 12);
});

test("section visibility uses the existing protected settings service and public controls", async () => {
  const [main, route, layout, page, app, service, genericAdmin] = await Promise.all([
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminLayout.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "SectionVisibilityAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "services", "portfolioService.js"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "GenericAdmin.jsx"), "utf8"),
  ]);
  assert.match(main, /path="\/admin\/section-visibility"/);
  assert.match(route, /"\/admin\/section-visibility"/);
  assert.match(layout, /Portfolio Section Visibility/);
  assert.match(page, /from\("website_settings"\)\.upsert/);
  assert.match(page, /public_visible: true/);
  assert.match(page, /if \(!enabled && !window\.confirm/);
  assert.match(page, /Section visibility could not be saved/);
  assert.match(page, /updateSetting\(SECTION_VISIBILITY_SETTING_KEY, data\.setting_value\)/);
  assert.match(service, /website_settings/);
  assert.match(genericAdmin, /neq\("setting_key", SECTION_VISIBILITY_SETTING_KEY\)/);
  assert.match(fullSql, /create policy "admin manage settings"[\s\S]*public\.is_admin\(\)/);
  assert.match(fullSql, /create policy "public read public settings"[\s\S]*public_visible = true/);
  assert.match(app, /getVisiblePortfolioSections/);
  assert.match(app, /isPortfolioSectionEnabled\(settings, "projects"\)/);
  assert.match(app, /id="coding-profiles"/);
  assert.match(app, /id="leadership"/);
  assert.match(app, /id="resume"/);
});

test("existing application tables and the current naming model are explicit", () => {
  const expectedTables = [
    "admin_users", "profiles", "projects", "skills", "education", "experience",
    "achievements", "certifications", "publications", "social_links", "contact_messages",
    "website_settings", "activity_logs", "contact_submission_limits",
  ];
  for (const table of expectedTables) {
    assert.match(fullSql, new RegExp(`create table if not exists public\\.${table}\\b`));
  }
  assert.match(fullSql, /headline text/);
  assert.match(fullSql, /subtitle text/);
  assert.match(fullSql, /short_introduction text/);
});

test("page metadata uses the configured profile name instead of a hardcoded personal name", async () => {
  const [app, html] = await Promise.all([
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "index.html"), "utf8"),
  ]);
  assert.match(app, /document\.title = title/);
  assert.match(app, /profile\?\.headline/);
  assert.match(app, /profile\?\.short_introduction/);
  assert.doesNotMatch(html, /ROKITH S/i);
  assert.match(html, /<title>Portfolio<\/title>/);
});

test("authorization and public content policies remain enabled", () => {
  for (const table of [
    "admin_users", "profiles", "projects", "skills", "education", "experience",
    "achievements", "certifications", "publications", "social_links", "contact_messages",
    "website_settings", "activity_logs", "contact_submission_limits",
  ]) {
    assert.match(fullSql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(fullSql, /user_id = auth\.uid\(\) and active = true/);
  assert.match(fullSql, /create policy "public read published projects".*status = 'published'/);
  assert.match(fullSql, /create policy "admin manage projects".*public\.is_admin\(\)/);
});

test("public profile phone is available only to authorized admins", async () => {
  const [migration, connectionTest, databaseTest, realtimeTest] = await Promise.all([
    readFile(path.join(migrationDir, "202612100003_protect_public_profile_phone.sql"), "utf8"),
    readFile(path.join(root, "scripts", "supabase_connection_test.mjs"), "utf8"),
    readFile(path.join(root, "supabase", "tests", "rls_test.sql"), "utf8"),
    readFile(path.join(root, "scripts", "supabase_realtime_test.mjs"), "utf8"),
  ]);
  assert.match(migration, /revoke select on table public\.profiles from anon/i);
  assert.match(migration, /drop policy if exists "public read published profiles"/i);
  assert.match(migration, /jsonb_build_object\([\s\S]*'full_name', p\.full_name/);
  assert.doesNotMatch(migration, /'phone'\s*,\s*p\.phone/);
  assert.match(connectionTest, /Object\.prototype\.hasOwnProperty\.call\(data\.profile, "phone"\)/);
  assert.match(connectionTest, /"workshops", "certifications", "publications"/);
  assert.doesNotMatch(connectionTest, /rpc\("submit_contact_message"/);
  assert.match(realtimeTest, /"publications"/);
  assert.match(databaseTest, /not has_table_privilege\('anon', 'public\.profiles', 'SELECT'\)/);
  assert.match(databaseTest, /get_public_portfolio_data\(\)->'profile' \? 'phone'/);
});

test("production hosts fall back to the SPA entry and env examples contain placeholders", async () => {
  const [packageJson, envExample, vercelConfig, redirects, deployment] = await Promise.all([
    readFile(path.join(root, "package.json"), "utf8"),
    readFile(path.join(root, ".env.example"), "utf8"),
    readFile(path.join(root, "vercel.json"), "utf8"),
    readFile(path.join(root, "public", "_redirects"), "utf8"),
    readFile(path.join(root, "DEPLOYMENT.md"), "utf8"),
  ]);
  assert.equal(JSON.parse(packageJson).scripts.test, "npm run test:project");
  assert.match(envExample, /^VITE_SUPABASE_URL=https:\/\/your-project\.supabase\.co$/m);
  assert.match(envExample, /^VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key$/m);
  assert.deepEqual(JSON.parse(vercelConfig).rewrites, [{ source: "/(.*)", destination: "/index.html" }]);
  assert.match(redirects, /^\/\* \/index\.html 200$/m);
  assert.match(deployment, /VITE_SUPABASE_URL/);
  assert.match(deployment, /VITE_SUPABASE_ANON_KEY/);
});

test("SECURITY DEFINER functions pin search_path", () => {
  const functionBodies = [...fullSql.matchAll(/create or replace function[\s\S]*?\$\$;/gi)]
    .map((match) => match[0])
    .filter((body) => /security definer/i.test(body));
  assert.ok(functionBodies.length > 0);
  for (const body of functionBodies) {
    assert.match(body, /set search_path = pg_catalog, public/i);
  }
});

test("minimum table privileges and the admin-only storage write policy are defined", () => {
  assert.match(completionMigration, /grant select on table public\.admin_users to authenticated/i);
  assert.match(anonAdminCheckMigration, /grant execute on function public\.is_admin\(\) to anon/i);
  assert.match(completionMigration, /revoke all on table storage\.objects from anon, authenticated/i);
  assert.match(completionMigration, /grant insert, update, delete on table storage\.objects to authenticated/i);
  assert.match(completionMigration, /create policy "admin upload portfolio media"[\s\S]*public\.is_admin\(\)/i);
  assert.match(completionMigration, /create policy "admin update portfolio media"[\s\S]*with check[\s\S]*public\.is_admin\(\)/i);
});

test("all required storage buckets have migration definitions", () => {
  for (const bucket of [
    "profile-media", "project-media", "achievement-media",
    "certification-media", "portfolio-documents",
  ]) {
    assert.match(completionMigration, new RegExp(`\\('${bucket}', '${bucket}',`));
  }
});

test("requested CMS modules reuse existing records and protect the new publication table", async () => {
  const [migration, main, route, layout, genericAdmin, adminService, portfolioService, hook] = await Promise.all([
    readFile(path.join(migrationDir, "202612100001_expand_portfolio_content.sql"), "utf8"),
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminLayout.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "GenericAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "services", "adminService.js"), "utf8"),
    readFile(path.join(root, "src", "services", "portfolioService.js"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
  ]);
  assert.match(migration, /add column if not exists content_type text not null default 'achievement'/);
  assert.match(migration, /add column if not exists category text not null default 'social'/);
  assert.match(migration, /create table if not exists public\.publications/);
  assert.match(migration, /public read published publications[\s\S]*status = 'published'/);
  assert.match(migration, /admin manage publications[\s\S]*public\.is_admin\(\)/);
  assert.match(migration, /alter publication supabase_realtime add table public\.publications/);
  for (const key of ["'workshops'", "'publications'", "'coding_profiles'"]) {
    assert.ok(migration.includes(key), `Public RPC should return ${key}.`);
  }
  for (const module of ["about", "internships", "workshops", "coding-profiles", "publications"]) {
    assert.match(main, new RegExp(`path="/admin/${module}"`));
    assert.match(route, new RegExp(`/admin/${module}`));
    assert.match(layout, new RegExp(`/admin/${module}`));
  }
  assert.match(genericAdmin, /\.from\(table\)\.delete\(\)\.eq\("id", row\.id\)\.select\("id"\)\.single\(\)/);
  assert.match(genericAdmin, /requiredFields/);
  assert.match(genericAdmin, /View entry/);
  assert.match(adminService, /deleteUnreferencedMedia/);
  assert.match(hook, /codingProfiles:\s*portfolio\?\.coding_profiles/);
  assert.match(hook, /publications:\s*portfolio\?\.publications/);
  assert.match(portfolioService, /"publications"/);
});

test("login and protected routes verify the authenticated UUID against the active admin row", async () => {
  const authService = await readFile(path.join(root, "src", "services", "adminAuthService.js"), "utf8");
  const login = await readFile(path.join(root, "src", "admin", "pages", "AdminLogin.jsx"), "utf8");
  const route = await readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8");
  assert.match(authService, /\.eq\("user_id", userId\)/);
  assert.match(authService, /\.eq\("active", true\)/);
  assert.match(login, /isActiveAdmin\(data\.user\.id\)/);
  assert.match(route, /isActiveAdmin\(user\.id\)/);
});

test("admin sidebar scrolls within the viewport while branding and main content remain independent", async () => {
  const styles = await readFile(path.join(root, "src", "styles.css"), "utf8");
  const sidebar = styles.match(/\.admin-sidebar \{([^}]*)\}/)?.[1] || "";
  const brand = styles.match(/\.admin-brand \{([^}]*)\}/)?.[1] || "";
  const nav = styles.match(/\.admin-sidebar nav \{([^}]*)\}/)?.[1] || "";
  const main = styles.match(/\.admin-main \{([^}]*)\}/)?.[1] || "";
  assert.match(sidebar, /height:100vh; height:100dvh/);
  assert.match(sidebar, /min-height:0; min-width:0/);
  assert.match(sidebar, /overflow-y:auto/);
  assert.match(sidebar, /overscroll-behavior-y:contain/);
  assert.match(brand, /position:sticky; top:0/);
  assert.match(nav, /min-height:0; min-width:0/);
  assert.match(main, /min-width:0/);
  assert.doesNotMatch(main, /overflow-y:auto/);
  assert.match(styles, /\.admin-sidebar::-webkit-scrollbar-thumb/);
});

test("frontend source does not contain a service-role key", async () => {
  const sourceFiles = [
    path.join(root, "src", "lib", "supabase.js"),
    path.join(root, "src", "services", "adminService.js"),
    path.join(root, "src", "services", "contactService.js"),
  ];
  const contents = await Promise.all(sourceFiles.map((file) => readFile(file, "utf8")));
  assert.doesNotMatch(contents.join("\n"), /service[_-]?role[_-]?key/i);
});

test("global pointer effects preserve native cursors and allow passive touch interactions", async () => {
  const [main, effects, styles] = await Promise.all([
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "InteractionEffects.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(main, /<InteractionEffects\s*\/>/);
  assert.match(effects, /prefers-reduced-motion/);
  for (const event of ["touchstart", "touchmove", "touchend"]) {
    assert.match(effects, new RegExp(`addEventListener\\("${event}".*\\{ passive: true \\}`));
    assert.match(effects, new RegExp(`removeEventListener\\("${event}"`));
  }
  assert.match(effects, /cancelAnimationFrame\(frame\)/);
  assert.doesNotMatch(styles, /body,\s*a,\s*button\s*\{\s*cursor:\s*none/);
});

test("profile image upload previews, persists, and refreshes shared portfolio state", async () => {
  const [profileAdmin, adminService, portfolioHook, app] = await Promise.all([
    readFile(path.join(root, "src", "admin", "pages", "ProfileAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "services", "adminService.js"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
  ]);
  assert.match(profileAdmin, /URL\.createObjectURL\(file\)/);
  assert.match(profileAdmin, /const bucket = "profile-media";[\s\S]*uploadMedia\(bucket, "profile", file/);
  assert.match(profileAdmin, /from\("profiles"\)\.update\(\{ \[field\]: uploaded\.url \}\)/);
  assert.match(profileAdmin, /if \(!profileLoaded\)/);
  assert.match(profileAdmin, /updateProfile\(/);
  assert.match(profileAdmin, /await refresh\(\)/);
  assert.match(adminService, /file\.size > maxBytes/);
  assert.match(adminService, /file\.type/);
  assert.match(portfolioHook, /profile_background_image \|\| ""/);
  assert.match(app, /url=\{profile\.backgroundUrl\}/);
  assert.match(portfolioHook, /profile: \{ \.\.\.current\.profile, \.\.\.updates \}/);
});

test("public motion stack uses one persistent city renderer, GSAP reveals, and public-only Lenis", async () => {
  const [manifest, main, app, heroScene, publicScroll] = await Promise.all([
    readFile(path.join(root, "package.json"), "utf8").then(JSON.parse),
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "HeroScene.jsx"), "utf8"),
    readFile(path.join(root, "src", "PublicScroll.jsx"), "utf8"),
  ]);
  for (const dependency of ["three", "gsap", "lenis"]) {
    assert.ok(manifest.dependencies[dependency], `${dependency} must be installed.`);
  }
  assert.match(main, /<PublicScroll\s*\/>/);
  assert.match(app, /lazy\(\(\) => import\("\.\/HeroScene\.jsx"\)\)/);
  assert.match(app, /<HeroScene[\s\S]*?isActive=\{loaderPhase === "ready" \|\| loaderPhase === "done"\}[\s\S]*?onReady=\{markCityReady\}[\s\S]*?\/>/);
  assert.match(app, /if \(!shellRef\.current \|\| loaderPhase !== "done"\) return undefined/);
  assert.equal((app.match(/<HeroScene(?:\s[^>]*)?\/>/g) || []).length, 1);
  assert.ok(app.indexOf("<HeroScene") < app.indexOf("<main>"));
  assert.doesNotMatch(app, /FloatingGlassEnvironment/);
  assert.match(app, /url=\{profile\.backgroundUrl\}/);
  assert.match(app, /ScrollTrigger\.create\(/);
  assert.match(app, /ScrollTrigger\.batch\(revealElements/);
  assert.match(app, /start: "top 88%"/);
  assert.match(app, /--timeline-progress/);
  assert.match(app, /trigger: processTimeline/);
  assert.match(app, /"--mag-x": `\$\{x\}px`/);
  assert.match(app, /className="project-card-open"/);
  assert.equal((heroScene.match(/new THREE\.WebGLRenderer/g) || []).length, 1);
  assert.match(heroScene, /createCity/);
  assert.match(heroScene, /function\* createCityGenerator/);
  assert.match(heroScene, /renderer\.compileAsync\(scene, camera\)/);
  assert.match(heroScene, /cityBuilt = city\.buildNextBatch\(\)/);
  assert.match(heroScene, /tickerControlRef\.current\?\.\(isActive\)/);
  assert.match(heroScene, /if \(city && !cityBuilt\) city\.dispose\(\)/);
  assert.match(heroScene, /citySetup\.return\(\)/);
  assert.match(heroScene, /createRoad/);
  assert.match(heroScene, /renderer\.dispose\(\)/);
  assert.match(publicScroll, /pathname === "\/admin" \|\| pathname\.startsWith\("\/admin\/"\)/);
  assert.match(publicScroll, /lenis\.raf\(time \* 1000\)/);
  assert.match(publicScroll, /window\.history\.scrollRestoration = "manual"/);
  assert.match(publicScroll, /window\.scrollTo\(0, 0\)/);
  assert.match(publicScroll, /window\.location\.hash/);
  assert.match(publicScroll, /portfolio:initialize-hero/);
  assert.match(publicScroll, /anchors: true/);
  assert.match(publicScroll, /ScrollTrigger\.addEventListener\("refresh", keepManualRestoration\)/);
  assert.match(publicScroll, /ScrollTrigger\.removeEventListener\("refresh", keepManualRestoration\)/);
  assert.doesNotMatch(publicScroll, /document\.querySelector\("\.portfolio-loader"\)|new MutationObserver/);
  assert.match(publicScroll, /gsap\.ticker\.remove\(tick\)/);
  assert.match(publicScroll, /lenis\.destroy\(\)/);
  assert.match(publicScroll, /lenis\?\.scrollTo\(0, \{ immediate: true \}\)/);
  assert.doesNotMatch(publicScroll, /scrollIntoView\(\)/);
});

test("startup reports real asset readiness and defers noncritical page work", async () => {
  const [index, main, app, heroScene, styles] = await Promise.all([
    readFile(path.join(root, "index.html"), "utf8"),
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "HeroScene.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(index, /family=Inter/);
  assert.match(index, /family=Space\+Grotesk/);
  assert.match(index, /media="print"/);
  assert.match(app, /document\.fonts\.ready/);
  assert.match(app, /document\.fonts\.load\(/);
  assert.match(app, /&&\s*!loading/);
  assert.match(app, /LOADING PORTFOLIO CONTENT/);
  assert.match(app, /portfolio:initialize-hero/);
  assert.match(app, /isActive=\{loaderPhase === "ready" \|\| loaderPhase === "done"\}/);
  assert.match(app, /onReady=\{markCityReady\}/);
  assert.match(app, /getEntriesByName\("first-contentful-paint"\)/);
  assert.match(app, /paintObserver\.observe\(\{ type: "paint", buffered: true \}\)/);
  assert.match(app, /INITIALIZING DIGITAL EXPERIENCE/);
  assert.match(app, /LOADING ASSETS/);
  assert.match(app, /BUILDING SMART CITY/);
  assert.match(app, /WELCOME TO \$\{loaderBrandText\} PORTFOLIO/);
  assert.match(app, /WELCOME TO THE PORTFOLIO/);
  assert.match(app, /aria-valuenow=\{loadingProgress\}/);
  const loaderExitStart = app.indexOf('if (loaderPhase !== "ready")');
  const portfolioRevealStart = app.indexOf('if (loaderPhase === "done" && !portfolioRevealing)');
  const loaderExit = app.slice(loaderExitStart, portfolioRevealStart);
  assert.match(loaderExit, /gsap\.set\(revealTargets, \{ autoAlpha: 0 \}\)/);
  assert.match(loaderExit, /timeline\.to\(loader/);
  assert.doesNotMatch(loaderExit, /timeline\.to\(revealTargets/);
  assert.match(app, /onComplete: \(\) => setPortfolioRevealing\(false\)/);
  assert.doesNotMatch(app, /fromTo\(hero\.querySelectorAll\("\.hero-reveal"\)/);
  assert.doesNotMatch(app, /fromTo\("\.hero-reveal"/);
  assert.doesNotMatch(app, /hero-reveal/);
  assert.match(app, /clearProps: "opacity,visibility"/);
  assert.match(app, /if \(loaderPhase === "done" && !portfolioRevealing\)/);
  assert.match(app, /Smart City initialization timed out/);
  assert.match(styles, /\.portfolio-loader \{[\s\S]*?position: fixed;[\s\S]*?inset: 0;[\s\S]*?display: flex;[\s\S]*?width: 100vw;[\s\S]*?height: 100dvh/);
  assert.match(styles, /\.portfolio-app\.is-startup-loading > :not\(\.portfolio-loader\)/);
  assert.doesNotMatch(app, /portfolio-loader-count|percent(?:age)?-ready/i);
  assert.match(main, /lazy\(\(\) => import\("\.\/admin\/pages\/HeroImageStudio\.jsx"\)\)/);
  assert.match(main, /lazy\(\(\) => import\("\.\/InteractionEffects\.jsx"\)\)/);
  assert.match(heroScene, /onReadyRef\.current\?\.\(\)/);
  assert.match(heroScene, /scheduleDecorations\(\)/);
  assert.match(heroScene, /const uniqueMaterials = new Set\(\)/);
  assert.match(styles, /\.portfolio-loader-track/);
  assert.match(styles, /\.venom-button::before/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.venom-button::before/);
  assert.match(styles, /\.portfolio-section > \.portfolio-container \{[\s\S]*?background: transparent;/);
});

test("loading screen and public branding use the Admin Profile name with a neutral fallback", async () => {
  const [app, hook, profileAdmin, portfolioService] = await Promise.all([
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "ProfileAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "services", "portfolioService.js"), "utf8"),
  ]);
  assert.match(app, /const \{ profile, loading, error, settings \} = usePortfolio\(\)/);
  assert.match(app, /const loaderBrandText = getProfileDisplayName\(profile\)\.replace/);
  assert.match(app, /const hasConfiguredProfileName = loaderBrandText !== "PORTFOLIO"/);
  assert.match(app, /portfolio-loader-brand">\{loaderBrandText\}<span>\.<\/span>/);
  assert.match(app, /function getProfileDisplayName\(profile\)/);
  assert.match(app, /function isPlaceholderProfileName\(value\)/);
  assert.match(app, /headline && !isPlaceholderProfileName\(headline\)/);
  assert.doesNotMatch(app, /ROKITH S|ROKITH <span>S\.<\/span>/);
  assert.match(hook, /name: ""/);
  assert.match(hook, /name: dbProfile\.full_name \|\| emptyProfile\.name/);
  assert.match(profileAdmin, /\["full_name", "Full Name"\]/);
  assert.match(profileAdmin, /supabase\.from\("profiles"\)/);
  assert.match(portfolioService, /const tables = \["profiles"/);
  assert.match(hook, /subscribeToPortfolio\(/);
});

test("Hero Image Studio is protected and maps published settings to the live hero", async () => {
  const [main, layout, route, studio, hook, app, profileAdmin, museum, styles] = await Promise.all([
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminLayout.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "HeroImageStudio.jsx"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "ProfileAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "museum", "MuseumEnvironment.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(main, /path="\/admin\/hero-image-studio"/);
  assert.match(layout, /hero-image-studio/);
  assert.match(route, /\/admin\/hero-image-studio/);
  assert.match(studio, /profile-media/);
  assert.match(studio, /hero_image_studio/);
  assert.match(studio, /cleanupHeroMedia/);
  assert.match(studio, /deleteUnreferencedMedia\("profile-media", url\)/);
  assert.match(studio, /deleteMedia\("profile-media", uploadedPath\)/);
  assert.match(studio, /window\.confirm/);
  assert.match(studio, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(studio, /file\.size > maxBytes/);
  assert.match(studio, /imageMetadata/);
  assert.equal((studio.match(/type="file"/g) || []).length, 1);
  assert.match(hook, /publishedStudio\.url/);
  assert.match(app, /objectPosition: position/);
  assert.match(app, /objectFit: "cover"/);
  assert.match(app, /about-portrait-frame/);
  assert.doesNotMatch(profileAdmin, /Profile Background<input/);
  assert.doesNotMatch(museum, /backgroundUrl/);
  assert.match(styles, /\.portfolio-hero-artwork-image[\s\S]*?object-fit: cover/);
  assert.match(app, /prefers-reduced-motion/);
});

test("Hero and About share the minimal transparent photo placeholder", async () => {
  const [app, styles] = await Promise.all([
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(app, /function ProfileImagePlaceholder/);
  assert.equal((app.match(/<ProfileImagePlaceholder className=/g) || []).length, 2);
  assert.equal((app.match(/<span>YOUR PHOTO<\/span>/g) || []).length, 1);
  assert.doesNotMatch(app, /IMAGE AWAITING CURATION|PERSONAL ARCHIVE|profile\.initials \|\| "RS"/);
  assert.match(app, /hasProfileImage && <span className="about-portrait-index"/);
  assert.match(app, /style=\{\{ objectFit: "cover"/);
  assert.match(styles, /\.profile-image-placeholder \{[^}]*backdrop-filter: blur\(2px\)/);
  assert.match(styles, /\.portfolio-hero-artwork-frame \{[^}]*background: rgba\(5,9,20,\.14\)/);
  assert.match(styles, /\.portfolio-hero-artwork-image \{[^}]*width: 100%;[^}]*height: 100%;[^}]*object-fit: cover;/);
  assert.match(styles, /\.portfolio-app \.about-portrait-frame \{[^}]*border-color: rgba\(220,20,60,\.66\)[^}]*box-shadow:/);
  assert.match(styles, /\.about-portrait-frame \{[^}]*padding: 0;/);
  assert.match(styles, /\.portfolio-app \.about-portrait-frame \{[^}]*padding: 0;/);
  assert.match(styles, /\.about-portrait-frame > img \{[^}]*width: 100%; height: 100%; border: 0; object-fit: cover;/);
  assert.match(styles, /\.profile-image-placeholder \{[^}]*width: 100%; height: 100%;[^}]*border: 0;/);
  assert.match(styles, /\.portfolio-app \.about-portrait-frame \{\s*float: none;\s*width: min\(100%,430px\);\s*aspect-ratio: 1;/);
  assert.match(styles, /\.portfolio-app \.about-portrait-frame \{ width: min\(100%,430px\); margin-bottom: 22px; \}/);
  assert.doesNotMatch(styles, /\.portfolio-hero-artwork-frame::before/);
  assert.match(styles, /0 0 28px rgba\(0,191,255,\.07\)/);
});

test("public Hero uses a procedural city scene and retains profile image integration", async () => {
  const [app, heroScene, styles] = await Promise.all([
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "HeroScene.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(app, /lazy\(\(\) => import\("\.\/HeroScene\.jsx"\)\)/);
  assert.match(app, /<HeroScene[\s\S]*?onReady=\{markCityReady\}[\s\S]*?onStageChange=\{markCityStages\}[\s\S]*?\/>/);
  assert.doesNotMatch(app, /FloatingGlassEnvironment/);
  assert.match(app, /url=\{profile\.backgroundUrl\}/);
  assert.doesNotMatch(app, /MuseumEnvironment|museum-project-select|portfolio-preloader/);
  assert.match(heroScene, /new THREE\.InstancedMesh/);
  assert.match(heroScene, /new THREE\.LOD/);
  assert.match(heroScene, /function createProfiledTowerGeometry/);
  assert.match(heroScene, /new THREE\.CatmullRomCurve3\(cameraPoints/);
  assert.match(heroScene, /function createVehicleGeometry/);
  assert.match(heroScene, /function createNightEnvironment/);
  assert.match(heroScene, /const CITY_COLORS = \[0x00bfff, 0xdc143c, 0xa855f7, 0x00e5ff, 0x00d6a3, 0xffb84d, 0xf5f5f5\]/);
  assert.match(heroScene, /function createAnimatedCityLightMaterial/);
  assert.match(heroScene, /aCityPermanent/);
  assert.match(heroScene, /city\.updateLights\(elapsed\)/);
  assert.match(heroScene, /const edgeLights = new THREE\.InstancedMesh/);
  assert.match(heroScene, /const roofBeacons = new THREE\.InstancedMesh/);
  assert.match(heroScene, /laneMarkers\.instanceColor\.needsUpdate = true/);
  assert.doesNotMatch(heroScene, /new THREE\.(PointLight|SpotLight)/);
  assert.match(heroScene, /facadeBands/);
  assert.match(heroScene, /createMountainLine/);
  assert.match(heroScene, /createRoad/);
  assert.match(heroScene, /ScrollTrigger\.create\(/);
  assert.match(heroScene, /end: "bottom bottom"/);
  assert.match(heroScene, /journeyProgress = isActiveRef\.current \? trigger\.progress : 0/);
  assert.match(heroScene, /prefers-reduced-motion/);
  assert.match(heroScene, /createParks\(scene, road\.curve, isMobile\)/);
  assert.match(heroScene, /renderer\.shadowMap\.enabled = !isMobile/);
  assert.doesNotMatch(heroScene, /window\.addEventListener\("pointermove", updatePointer/);
  assert.match(heroScene, /geometry\.dispose\(\)/);
  assert.match(heroScene, /renderer\.dispose\(\)/);
  assert.match(heroScene, /setWebglAvailable\(false\)/);
  assert.match(styles, /\.hero-city-scene \{ position: fixed/);
  assert.match(styles, /\.hero-city-scene \{[^}]*#050914[^}]*#0b1426/);
  assert.match(styles, /\.portfolio-app \.portfolio-section \{[^}]*rgba\(5,9,20,\.17\)/);
  assert.match(styles, /\.portfolio-hero-copy[^}]*rgba\(20,21,24,\.7\)[^}]*backdrop-filter: blur\(18px\)/);
  assert.match(styles, /--page-bg: #050914;[\s\S]*--page-accent: #dc143c/);
  assert.doesNotMatch(styles, /--page-bg: #f4f8fc/);
  assert.match(styles, /\.admin-shell \{ min-height:100vh; min-height:100dvh; min-width:0; display:flex; background:#0b0c11;/);
  assert.ok(app.indexOf('settings, "about"') < app.indexOf('settings, "projects"'));
});

test("city camera spline covers every public section and ends at the original Contact framing", async () => {
  const heroScene = await readFile(path.join(root, "src", "HeroScene.jsx"), "utf8");
  for (const section of [
    "home", "about", "education", "skills", "work", "process", "photography",
    "internships", "certifications", "achievements", "workshops", "coding-profiles",
    "leadership", "resume",
  ]) {
    assert.match(heroScene, new RegExp(`id: "${section}", position:`));
  }
  assert.match(heroScene, /id: "contact", position: \[-4, 66, -2080\]/);
  assert.match(heroScene, /id: "contact", position: \[-4, 66, -2080\], target: \[14, 29, -2225\]/);
  assert.doesNotMatch(heroScene, /overview-rise|id: "overview"/);
  assert.doesNotMatch(heroScene, /lastSection\.progress = Math\.min/);
  assert.match(heroScene, /new THREE\.Vector3\(18, 7\.5, -2320\)/);
  assert.match(heroScene, /const rows = isMobile \? 57 : 65/);
  assert.match(heroScene, /createCity\(scene, isMobile, road\.intersectionZs\)/);
  assert.match(heroScene, /new THREE\.CatmullRomCurve3\(cameraPoints, false, "centripetal"\)/);
  assert.match(heroScene, /cameraBankGoal = THREE\.MathUtils\.clamp/);
  assert.match(heroScene, /camera\.up\.set\(0, 1, 0\)/);
  assert.match(heroScene, /let journeyHasStarted = false/);
  assert.match(heroScene, /if \(!journeyHasStarted\)[\s\S]*?camera\.position\.copy\(cameraGoalPosition\)/);
  assert.match(heroScene, /if \(journeyProgress > 0\) journeyHasStarted = true/);
  assert.doesNotMatch(heroScene, /Math\.sin\(elapsed \* 0\.18\)|pointerX \* 0\.8|pointerY \* 0\.35/);
  assert.doesNotMatch(heroScene, /addEventListener\("pointermove", updatePointer/);
});

test("social contact links validate and normalize platform destinations", () => {
  assert.equal(normalizeSocialLink("WhatsApp", "+1 (555) 123-4567").url, "https://wa.me/15551234567");
  assert.equal(getSocialLinkHref("WhatsApp", "https://wa.me/15551234567"), "https://wa.me/15551234567");
  assert.equal(getSocialLinkHref("Email", "hello@example.com"), "mailto:hello@example.com");
  assert.equal(getSocialLinkHref("Phone", "+1 555 123 4567"), "tel:+15551234567");
  assert.equal(getSocialLinkHref("LinkedIn", "linkedin.com/in/example"), "https://linkedin.com/in/example");
  assert.equal(getSocialLinkHref("GitHub", "https://github.com/example"), "https://github.com/example");
  assert.match(normalizeSocialLink("Email", "not-an-email").error, /valid email/);
  assert.match(normalizeSocialLink("LinkedIn", "https://example.com/in/user").error, /LinkedIn profile/);
  assert.equal(getSocialLinkHref("GitHub", "javascript:alert(1)"), "");
});

test("social link migration allows international phone links without changing visibility security", async () => {
  const migration = await readFile(
    path.join(migrationDir, "202612100002_social_links_contact_protocols.sql"),
    "utf8",
  );
  assert.match(migration, /lower\(platform\) = 'phone'[\s\S]*url ~ '\^tel:\[\+\]\[1-9\]\[0-9\]\{7,14\}\$'/);
  assert.match(migration, /lower\(platform\) = 'email'/);
  assert.match(fullSql, /create policy "public read visible social links" on public\.social_links for select using \(visible = true\)/);
  assert.match(fullSql, /create policy "admin manage social links" on public\.social_links for all using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/);
});

test("public portfolio collections use database rows without sample fallbacks", async () => {
  const [portfolioHook, app] = await Promise.all([
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
  ]);
  assert.match(portfolioHook, /projects:\s*\[\]/);
  assert.match(portfolioHook, /projects:\s*\(portfolio\?\.projects \|\| \[\]\)\.map/);
  assert.match(portfolioHook, /skills:\s*\(portfolio\?\.skills \|\| \[\]\)\.map/);
  assert.doesNotMatch(portfolioHook, /from ["']\.\.\/data\.js["']/);
  assert.match(app, /Published projects will appear here when available\./);
  assert.match(app, /error \? "The collection could not be loaded\."/);
  assert.match(app, /PREVIEW UNAVAILABLE/);
});

test("published case studies and portfolio image sections use CMS-backed content", async () => {
  const [migration, projectEditor, portfolioHook, app] = await Promise.all([
    readFile(path.join(root, "supabase", "migrations", "202612090001_project_case_study_fields.sql"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "ProjectsAdmin.jsx"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
  ]);
  for (const field of ["research", "wireframe_urls", "visual_design", "iterations", "final_result", "technical_decisions", "screenshot_urls"]) {
    assert.match(migration, new RegExp(`add column if not exists ${field}`));
    assert.match(projectEditor, new RegExp(field));
  }
  assert.match(portfolioHook, /screenshotUrls:\s*project\.screenshot_urls/);
  assert.match(projectEditor, /function missingCaseStudyDetails\(project\)/);
  assert.match(projectEditor, /function isWebUrl\(value\)/);
  assert.match(projectEditor, /Complete before publishing:/);
  assert.match(projectEditor, /live demo URL/);
  assert.match(projectEditor, /GitHub URL/);
  assert.match(app, /function DesignProcess\(\{ index \}\)/);
  assert.match(app, /function PhotographyGallery\(\{ index \}\)/);
  assert.match(app, /id="process"/);
  assert.match(app, /id="photography"/);
  assert.match(app, /Published images will appear here when available\./);
  assert.ok(app.indexOf('settings, "about"') < app.indexOf('settings, "projects"'));
  assert.ok(app.indexOf('settings, "projects"') < app.indexOf("<DesignProcess index="));
  assert.ok(app.indexOf("<DesignProcess index=") < app.indexOf("<PhotographyGallery index="));
});

test("portfolio realtime subscriptions use unique channels and register listeners before subscribing", async () => {
  const service = await readFile(path.join(root, "src", "services", "portfolioService.js"), "utf8");
  assert.match(service, /portfolio-live-\$\{subscriptionId\}/);
  assert.ok(service.indexOf('channel.on("postgres_changes"') < service.indexOf("channel.subscribe("));
});

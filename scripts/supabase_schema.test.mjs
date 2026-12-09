import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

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

test("existing application tables and the current naming model are explicit", () => {
  const expectedTables = [
    "admin_users", "profiles", "projects", "skills", "education", "experience",
    "achievements", "certifications", "social_links", "contact_messages",
    "website_settings", "activity_logs", "contact_submission_limits",
  ];
  for (const table of expectedTables) {
    assert.match(fullSql, new RegExp(`create table if not exists public\\.${table}\\b`));
  }
  assert.match(fullSql, /headline text/);
  assert.match(fullSql, /subtitle text/);
  assert.match(fullSql, /short_introduction text/);
});

test("authorization and public content policies remain enabled", () => {
  for (const table of [
    "admin_users", "profiles", "projects", "skills", "education", "experience",
    "achievements", "certifications", "social_links", "contact_messages",
    "website_settings", "activity_logs", "contact_submission_limits",
  ]) {
    assert.match(fullSql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(fullSql, /user_id = auth\.uid\(\) and active = true/);
  assert.match(fullSql, /create policy "public read published projects".*status = 'published'/);
  assert.match(fullSql, /create policy "admin manage projects".*public\.is_admin\(\)/);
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

test("login and protected routes verify the authenticated UUID against the active admin row", async () => {
  const authService = await readFile(path.join(root, "src", "services", "adminAuthService.js"), "utf8");
  const login = await readFile(path.join(root, "src", "admin", "pages", "AdminLogin.jsx"), "utf8");
  const route = await readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8");
  assert.match(authService, /\.eq\("user_id", userId\)/);
  assert.match(authService, /\.eq\("active", true\)/);
  assert.match(login, /isActiveAdmin\(data\.user\.id\)/);
  assert.match(route, /isActiveAdmin\(user\.id\)/);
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
  assert.match(app, /<HeroScene onReady=\{markCityReady\} onStageChange=\{markCityStages\}\s*\/>/);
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
  assert.match(heroScene, /cityBuilt = city\.buildNextBatch\(\)/);
  assert.match(heroScene, /if \(!cityBuilt\) city\.dispose\(\)/);
  assert.match(heroScene, /createRoad/);
  assert.match(heroScene, /renderer\.dispose\(\)/);
  assert.match(publicScroll, /pathname === "\/admin" \|\| pathname\.startsWith\("\/admin\/"\)/);
  assert.match(publicScroll, /lenis\.raf\(time \* 1000\)/);
  assert.match(publicScroll, /gsap\.ticker\.remove\(tick\)/);
  assert.match(publicScroll, /lenis\.destroy\(\)/);
  assert.match(publicScroll, /lenis\.scrollTo\(target, \{ immediate: true, offset: -88 \}\)/);
  assert.match(publicScroll, /target\?\.scrollIntoView\(\)/);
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
  assert.match(app, /HeroScene onReady=\{markCityReady\}/);
  assert.match(app, /getEntriesByName\("first-contentful-paint"\)/);
  assert.match(app, /paintObserver\.observe\(\{ type: "paint", buffered: true \}\)/);
  assert.match(app, /INITIALIZING DIGITAL EXPERIENCE/);
  assert.match(app, /LOADING ASSETS/);
  assert.match(app, /BUILDING SMART CITY/);
  assert.match(app, /WELCOME TO ROKITH S PORTFOLIO/);
  assert.match(app, /aria-valuenow=\{loadingProgress\}/);
  assert.match(app, /timeline\.to\(revealTargets/);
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
  assert.match(styles, /\.portfolio-section > \.portfolio-container \{[\s\S]*?background: transparent;/);
});

test("Hero Image Studio is protected and maps published settings to the live hero", async () => {
  const [main, layout, route, studio, hook, app] = await Promise.all([
    readFile(path.join(root, "src", "main.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminLayout.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "AdminRoute.jsx"), "utf8"),
    readFile(path.join(root, "src", "admin", "pages", "HeroImageStudio.jsx"), "utf8"),
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
  ]);
  assert.match(main, /path="\/admin\/hero-image-studio"/);
  assert.match(layout, /hero-image-studio/);
  assert.match(route, /\/admin\/hero-image-studio/);
  assert.match(studio, /profile-media/);
  assert.match(studio, /hero_image_studio/);
  assert.match(studio, /window\.confirm/);
  assert.match(studio, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(hook, /publishedStudio\.url/);
  assert.match(app, /objectPosition: position/);
  assert.match(app, /prefers-reduced-motion/);
});

test("public Hero uses a procedural city scene and retains profile image integration", async () => {
  const [app, heroScene, styles] = await Promise.all([
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "HeroScene.jsx"), "utf8"),
    readFile(path.join(root, "src", "styles.css"), "utf8"),
  ]);
  assert.match(app, /lazy\(\(\) => import\("\.\/HeroScene\.jsx"\)\)/);
  assert.match(app, /<HeroScene onReady=\{markCityReady\} onStageChange=\{markCityStages\}\s*\/>/);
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
  assert.match(heroScene, /journeyProgress = trigger\.progress/);
  assert.match(heroScene, /prefers-reduced-motion/);
  assert.match(heroScene, /createParks\(scene, road\.curve, isMobile\)/);
  assert.match(heroScene, /renderer\.shadowMap\.enabled = !isMobile/);
  assert.match(heroScene, /window\.addEventListener\("pointermove", updatePointer/);
  assert.match(heroScene, /geometry\.dispose\(\)/);
  assert.match(heroScene, /renderer\.dispose\(\)/);
  assert.match(heroScene, /setWebglAvailable\(false\)/);
  assert.match(styles, /\.hero-city-scene \{ position: fixed/);
  assert.match(styles, /\.hero-city-scene \{[^}]*#050914[^}]*#0b1426/);
  assert.match(styles, /\.portfolio-app \.portfolio-section \{[^}]*rgba\(5,9,20,\.17\)/);
  assert.match(styles, /\.portfolio-hero-copy[^}]*rgba\(20,21,24,\.7\)[^}]*backdrop-filter: blur\(18px\)/);
  assert.match(styles, /--page-bg: #050914;[\s\S]*--page-accent: #dc143c/);
  assert.doesNotMatch(styles, /--page-bg: #f4f8fc/);
  assert.match(styles, /\.admin-shell \{ min-height:100vh; display:flex; background:#0b0c11;/);
  assert.ok(app.indexOf("<About />") < app.indexOf("<Work />"));
});

test("city camera spline covers every public section and ends at an elevated panorama", async () => {
  const heroScene = await readFile(path.join(root, "src", "HeroScene.jsx"), "utf8");
  for (const section of ["home", "about", "work", "process", "photography", "skills", "learning"]) {
    assert.match(heroScene, new RegExp(`id: "${section}", position:`));
  }
  assert.match(heroScene, /id: "contact", position: \[120, 190, -810\]/);
  assert.match(heroScene, /new THREE\.CatmullRomCurve3\(cameraPoints, false, "centripetal"\)/);
  assert.match(heroScene, /cameraBankGoal = THREE\.MathUtils\.clamp/);
});

test("public project exhibition uses published portfolio rows without sample fallbacks", async () => {
  const [portfolioHook, app, data] = await Promise.all([
    readFile(path.join(root, "src", "hooks", "usePortfolioData.js"), "utf8"),
    readFile(path.join(root, "src", "App.jsx"), "utf8"),
    readFile(path.join(root, "src", "data.js"), "utf8"),
  ]);
  assert.match(portfolioHook, /projects:\s*\[\]/);
  assert.match(portfolioHook, /portfolio\?\.projects\?\.length\s*\?\s*portfolio\.projects\.map/);
  assert.doesNotMatch(data, /export const projects\s*=/);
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
  assert.match(app, /function DesignProcess\(\)/);
  assert.match(app, /function PhotographyGallery\(\)/);
  assert.match(app, /id="process"/);
  assert.match(app, /id="photography"/);
  assert.match(app, /Published images will appear here when available\./);
  assert.ok(app.indexOf("<About />") < app.indexOf("<Work />"));
  assert.ok(app.indexOf("<Work />") < app.indexOf("<DesignProcess />"));
  assert.ok(app.indexOf("<DesignProcess />") < app.indexOf("<PhotographyGallery />"));
});

test("portfolio realtime subscriptions use unique channels and register listeners before subscribing", async () => {
  const service = await readFile(path.join(root, "src", "services", "portfolioService.js"), "utf8");
  assert.match(service, /portfolio-live-\$\{subscriptionId\}/);
  assert.ok(service.indexOf('channel.on("postgres_changes"') < service.indexOf("channel.subscribe()"));
});

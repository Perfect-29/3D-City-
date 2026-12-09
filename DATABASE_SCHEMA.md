# Database Schema

## Application tables

- `admin_users`: authorized owner accounts linked to `auth.users`.
- `profiles`: one or more published profile records.
- `projects`: portfolio projects, publication status, display order, and optional case-study copy/media (`research`, `wireframe_urls`, `visual_design`, `iterations`, `final_result`, `technical_decisions`, and `screenshot_urls`). Project briefs, problem statements, repository links, and demos use the existing `description`, `problem_statement`, `github_url`, and `demo_url` fields.
- `skills`: categorized skills and proficiency.
- `education`: academic records.
- `experience`: internships, work, training, freelance, and research.
- `achievements`: achievements and status.
- `certifications`: credentials and certificate links.
- `social_links`: visible platform links.
- `contact_messages`: private contact submissions.
- `website_settings`: JSON setting values.
- `activity_logs`: admin mutations.
- `contact_submission_limits`: server-side contact rate-limit state.

Hero content (`headline`, `subtitle`, and `short_introduction`) is stored on `profiles`; settings are stored in `website_settings`. These names match the current React application and are intentionally not duplicated in separate `hero_sections` or `site_settings` tables.

## Key functions

- `is_admin()`: checks an active `admin_users` row for `auth.uid()`.
- `get_public_portfolio_data()`: returns only public portfolio data.
- `submit_contact_message(...)`: validates and rate-limits public contact submissions.
- `publish_project(uuid)`: publishes a project for an authenticated admin.
- `update_updated_at()`: maintains update timestamps.
- `log_admin_activity()`: writes admin mutation activity.

## Security model

Public policies allow only published or visible portfolio records. Contact messages are not readable by anon users and require admin authorization for reads or updates. Storage uploads require `is_admin()`.

New media uploads use `profile-media`, `project-media`, `achievement-media`, `certification-media`, and `portfolio-documents`. Legacy buckets remain available for existing content. The migrations, seed, and RLS tests are in `supabase/`.

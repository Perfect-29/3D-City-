# Database Schema

## Application tables

- `admin_users`: authorized owner accounts linked to `auth.users`.
- `profiles`: one or more published profile records.
- `projects`: portfolio projects, publication status, display order, and optional case-study copy/media (`research`, `wireframe_urls`, `visual_design`, `iterations`, `final_result`, `technical_decisions`, and `screenshot_urls`). Project briefs, problem statements, repository links, and demos use the existing `description`, `problem_statement`, `github_url`, and `demo_url` fields.
- `skills`: categorized skills and proficiency.
- `education`: academic records.
- `experience`: work, internships, training, freelance, and research; the admin uses `employment_type = 'internship'` to keep internships separately manageable.
- `achievements`: achievements and workshops, distinguished by `content_type`.
- `certifications`: credentials and certificate links.
- `publications`: published research or writing records with authors, publisher, date, DOI, and URL.
- `social_links`: visible social and coding-profile links, distinguished by `category`.
- `contact_messages`: private contact submissions.
- `website_settings`: JSON setting values, including the single `portfolio_section_visibility` object with stable keys for the 13 public sections.
- `activity_logs`: admin mutations.
- `contact_submission_limits`: server-side contact rate-limit state.

Hero and About content (`headline`, `subtitle`, `short_introduction`, `about`, `career_objective`, and `specialties`) is stored on `profiles`; settings such as the editable `design_process` JSON are stored in `website_settings`. These names match the current React application and are intentionally not duplicated in separate `hero_sections` or `site_settings` tables.

## Key functions

- `is_admin()`: checks an active `admin_users` row for `auth.uid()`.
- `get_public_portfolio_data()`: returns only public portfolio data.
- `submit_contact_message(...)`: validates and rate-limits public contact submissions.
- `publish_project(uuid)`: publishes a project for an authenticated admin.
- `update_updated_at()`: maintains update timestamps.
- `log_admin_activity()`: writes admin mutation activity.

## Security model

Public policies allow only published or visible portfolio records. Contact messages are not readable by anon users and require admin authorization for reads or updates. Storage uploads require `is_admin()`.

The section visibility object reuses `website_settings`; it does not add tables or migrations. Its public-readable row is required by the existing portfolio RPC, while writes are restricted by the existing administrator-only settings policy.

The public portfolio RPC filters workshops and achievements by `content_type`, social and coding links by `category`, and publications by their published status. The `publications` table has the same admin-only write policy and public-read publication policy as the existing content tables.

New media uploads use `profile-media`, `project-media`, `achievement-media`, `certification-media`, and `portfolio-documents`. Legacy buckets remain available for existing content. The migrations, seed, and RLS tests are in `supabase/`.

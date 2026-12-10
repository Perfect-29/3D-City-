# Admin Setup

## Create the owner

1. Open the Supabase project.
2. Go to Authentication > Users.
3. Add your administrator email.
4. Set a strong password outside source code and chat.
5. Copy the generated Auth UUID.

For the already configured project, the existing admin authorization row is in place. For a new Supabase project, update [bootstrap_first_admin.sql](/D:/portfolio%20rokith/supabase/bootstrap_first_admin.sql) with the new Auth UUID and email, then run it in the SQL Editor.

## Sign in

Open `http://127.0.0.1:5173/admin` and sign in with your administrator email and private password.

## Protected modules

Use **Portfolio Section Visibility** to control the 13 public portfolio sections independently. Enable All and Disable All are available; disabling all sections requires confirmation. Hiding a section only changes its public rendering and navigation link, and does not delete its records or uploaded media. The setting is stored as the `portfolio_section_visibility` JSON value in `website_settings`; its public read and administrator write remain governed by the existing RLS policies.

The dashboard protects:

- Portfolio Section Visibility
- Profile
- About
- Projects
- Skills
- Education
- Experience
- Internships
- Achievements
- Workshops
- Certifications
- Publications
- Social links
- Coding profiles
- Resume
- Messages
- Settings

Frontend protection is backed by RLS and `is_admin()` checks. Public users cannot grant themselves admin access.

The public portfolio already listens to `website_settings` through its shared Realtime subscription. The visibility page updates the current tab after a successful save; cross-tab delivery depends on the connected Supabase Realtime configuration.

Internships are stored in `experience`, workshops in `achievements`, and coding profiles in `social_links`; their type/category fields keep them distinct from the existing admin lists. Publications have a dedicated RLS-protected table. Design-process steps can be maintained as the public JSON setting with key `design_process`; use a value shaped like `{"summary":"Optional introduction","steps":[{"title":"Research","description":"A description"}]}`.

## Hero image and profile photo

Use **Hero Image Management** for the single public hero image. Choose a JPG/JPEG, PNG, or WebP image up to 5 MB; the admin previews it locally, uploads it to the existing `profile-media` bucket, and lets you save a draft, publish, replace, or remove it. The published URL is shared by the Hero and About image frames; removing it leaves both frames in their designed empty state. The image is backed by `website_settings.hero_image_studio` and the existing `profiles.profile_background_image` field. Only authenticated active administrators can write the setting or upload media.

The separate Profile photo field remains in Profile for profile metadata and is not the public hero image. Other profile text fields still require **Save & publish**.

## Password reset

Use the Forgot password link on `/admin`. Configure an SMTP provider and redirect URLs in Supabase Authentication for production password-reset emails.

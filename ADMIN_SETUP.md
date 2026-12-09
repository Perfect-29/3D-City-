# Admin Setup

## Create the owner

1. Open the Supabase project.
2. Go to Authentication > Users.
3. Add `admin@rokith.dev`.
4. Set a strong password outside source code and chat.
5. Copy the generated Auth UUID.

For the already configured project, the existing admin authorization row is in place. For a new Supabase project, update [bootstrap_first_admin.sql](/D:/portfolio%20rokith/supabase/bootstrap_first_admin.sql) with the new Auth UUID and email, then run it in the SQL Editor.

## Sign in

Open `http://127.0.0.1:5173/admin` and sign in with `admin@rokith.dev` and the private password.

## Protected modules

The dashboard protects:

- Profile
- Projects
- Skills
- Education
- Experience
- Achievements
- Certifications
- Social links
- Resume
- Messages
- Settings

Frontend protection is backed by RLS and `is_admin()` checks. Public users cannot grant themselves admin access.

## Profile images

In Profile, choose a JPEG, PNG, or WebP image up to 5 MB. The admin previews it locally, uploads it to the existing `profile-media` bucket, and saves its URL to `profiles.profile_image` or `profiles.profile_background_image`. Profile photo updates appear in the homepage hero immediately and remain available after refresh. Other profile text fields still require **Save & publish**. Previous uploaded files are retained so files referenced elsewhere are not deleted accidentally.

## Password reset

Use the Forgot password link on `/admin`. Configure an SMTP provider and redirect URLs in Supabase Authentication for production password-reset emails.

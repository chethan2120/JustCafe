-- Link a Supabase Auth user to the staff allowlist (public.admin_users).
--
-- You MUST run this in the Supabase SQL Editor — it runs as the database owner
-- and bypasses RLS. The app cannot insert the first admin row from the browser
-- because RLS requires you to already be an admin.
--
-- 1) Create the user under Authentication → Users (email + password), OR use "Invite".
-- 2) Replace the email below if needed, then run the whole script.
--
-- If login still fails with "duplicate key" on email, you may have an old row with a
-- wrong auth_user_id. Uncomment and run once, then run the INSERT again:
-- DELETE FROM public.admin_users WHERE lower(email) = lower('cafe@gmail.com');

INSERT INTO public.admin_users (auth_user_id, email)
SELECT u.id, u.email
FROM auth.users AS u
WHERE lower(u.email) = lower('cafe@gmail.com')
ON CONFLICT (auth_user_id) DO UPDATE
SET
  email = EXCLUDED.email,
  updated_at = now();

-- Verify (optional):
-- SELECT au.* FROM public.admin_users au
-- JOIN auth.users u ON u.id = au.auth_user_id
-- WHERE lower(au.email) = lower('cafe@gmail.com');

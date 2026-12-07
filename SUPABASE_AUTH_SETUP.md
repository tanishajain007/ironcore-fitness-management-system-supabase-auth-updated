# IRONCORE FITNESS — Supabase Auth setup

## Environment variables

Copy `.env.example` to `.env.local` and set:

- `NEXT_PUBLIC_SUPABASE_URL`: Project URL from Supabase → Settings → API.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Publishable/anon key from Supabase → Settings → API.
- `SUPABASE_SERVICE_ROLE_KEY`: Secret service-role key from Supabase → Settings → API. Server only; never commit or expose it in browser code.
- `DATABASE_URL`: PostgreSQL connection string from Supabase → Connect. Use the pooler connection string on Vercel.
- `ADMIN_BOOTSTRAP_TOKEN`: One-time long random secret for first admin creation.

## Database

For a fresh project, run `supabase/migrations/001_ironcore_core.sql` once, or use `database/schema.sql` as a snapshot—never both. The migration's `ironcore_auth_user_created` trigger inserts a matching profile and member record whenever Supabase Auth creates a user.

For an existing project where migration 001 has already been applied, do not rerun it blindly. Run `supabase/migrations/002_supabase_auth_account_provisioning.sql` once. Verify that `public.ironcore_create_auth_profile()` and the `ironcore_auth_user_created` trigger exist before testing registration.

## First administrator

1. Set `ADMIN_BOOTSTRAP_TOKEN` on the server.
2. Open `/setup-admin` and submit the same token plus the admin's name, email and a strong password (12+ characters).
3. The server creates the account through Supabase Auth, promotes the database profile to `admin`, and signs the administrator in.
4. Remove `ADMIN_BOOTSTRAP_TOKEN` from `.env.local` and Vercel after successful setup.

Public `/register` creates only member accounts. Admins can create member and trainer login accounts from the management dashboard; those accounts are provisioned through the server-only Supabase Admin API and receive a one-time password for secure handoff.

## Role-based login

- `/admin/login` — admin role only.
- `/member/login` — member role only.
- `/trainer/login` — trainer role only.

Every protected API route calls `requireUser()`, which verifies the Supabase Auth user and then loads the active role from `public.profiles`. Changing the role in a client request is not supported.

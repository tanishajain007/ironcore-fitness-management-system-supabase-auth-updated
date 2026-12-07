# IRONCORE database setup

## Important: Supabase Auth + Supabase PostgreSQL

This version uses **Supabase Authentication** for all member, trainer and admin sign-ins. The `auth.users` trigger in the SQL migration creates the matching `public.profiles` row and member record. Public registration always creates a member; the browser cannot select an admin or trainer role.

The Next.js server uses `DATABASE_URL` with Drizzle for application data and `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` for cookie-based Supabase Auth. `SUPABASE_SERVICE_ROLE_KEY` is server-only and is used for secure staff account provisioning and the one-time first-admin bootstrap. Never expose it with a `NEXT_PUBLIC_` prefix or commit real secrets.

## Fresh Supabase project setup

1. Create a Supabase project and open **SQL Editor → New query**.
2. Run `supabase/migrations/001_ironcore_core.sql` once. It installs the app tables, RLS policies, storage buckets, and the `auth.users` profile trigger.
3. Optionally run `database/seed.sql` for starter membership plans and public gym settings.
4. Copy `.env.example` to `.env.local` and fill in the Supabase project URL, anon/publishable key, service-role key, and PostgreSQL connection string. Keep the service-role key and `DATABASE_URL` server-only.
5. Set a long random `ADMIN_BOOTSTRAP_TOKEN`, start the app, and open `/setup-admin` to create the first administrator.
6. After the first admin is created, remove `ADMIN_BOOTSTRAP_TOKEN` from local and deployment environment variables. The bootstrap endpoint also refuses to run once an admin exists.
7. Configure Supabase **Authentication → URL Configuration** with your local and deployed site URLs. Configure email confirmation according to your needs. If confirmation is enabled, new members must confirm their email before signing in.

For an existing database that already ran migration 001, also run `supabase/migrations/002_supabase_auth_account_provisioning.sql` once. This adds the service-role-only account promotion/deactivation RPC used by secure admin and trainer provisioning.

The legacy `credentials` and `sessions` tables may remain in an already-created database for backward compatibility, but this application no longer reads or writes them. Passwords are managed only by Supabase Auth.

## SQL files

- `supabase/migrations/001_ironcore_core.sql` — versioned Supabase migration;
  creates the application tables, indexes, triggers, RLS policies, storage
  buckets and analytics views.
- `database/schema.sql` — complete SQL snapshot of the migration for reference
  or manual setup. **Do not run it in addition to the migration.**
- `database/seed.sql` — optional, repeatable starter membership plans and
  basic gym settings.

## Drizzle commands

The application TypeScript schema is `src/db/schema.ts`. After changing it,
use the scripts below with `DATABASE_URL` configured:

- `npm run db:generate` — generate a Drizzle migration from schema changes.
- `npm run db:migrate` — apply generated Drizzle migrations.
- `npm run db:push` — push the Drizzle schema directly (development only).
- `npm run db:studio` — open Drizzle Studio.

The checked-in Supabase SQL migration is the canonical initial setup for this
project. Do not apply both that migration and `database/schema.sql`.

## Existing database warning

Do not rerun the initial migration blindly on a database that already contains
some of these tables or policies. Back up the project first and inspect the
existing schema. The migration is intended for a fresh Supabase project.

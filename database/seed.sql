-- Optional starter data for a fresh IRONCORE database.
-- Run after applying supabase/migrations/001_ironcore_core.sql.
-- Safe to re-run: membership plans are upserted by their unique name.

insert into public.membership_plans
  (name, description, price_inr, duration_days, features, trainer_sessions, popular, active)
values
  ('Starter', 'A simple plan to build a consistent gym routine.', 999.00, 30,
   '["Gym access","Locker access","Fitness assessment"]'::jsonb, 0, false, true),
  ('Pro', 'A balanced plan with personal training support.', 2499.00, 90,
   '["Gym access","Locker access","Fitness assessment","Workout plan"]'::jsonb, 2, true, true),
  ('Elite', 'Extended access with dedicated coaching sessions.', 6999.00, 365,
   '["Gym access","Locker access","Fitness assessment","Personal workout plan","Priority support"]'::jsonb, 12, false, true)
on conflict (name) do update set
  description = excluded.description,
  price_inr = excluded.price_inr,
  duration_days = excluded.duration_days,
  features = excluded.features,
  trainer_sessions = excluded.trainer_sessions,
  popular = excluded.popular,
  active = excluded.active;

insert into public.gym_settings (key, value, is_public)
values
  ('gym_name', 'IRONCORE FITNESS', true),
  ('currency', 'INR', true),
  ('timezone', 'Asia/Kolkata', true)
on conflict (key) do update set
  value = excluded.value,
  is_public = excluded.is_public;

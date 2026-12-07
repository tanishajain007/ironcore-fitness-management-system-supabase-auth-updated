-- IRONCORE FITNESS complete PostgreSQL/Supabase migration
-- Requires PostgreSQL 15+ and the Supabase auth/storage schemas.
-- Apply this migration OR schema.sql as a snapshot, never both.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email varchar(255) not null unique,
  full_name varchar(120) not null,
  role varchar(20) not null default 'member' check (role in ('admin','member','trainer')),
  phone varchar(32),
  photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credentials (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  member_code varchar(24) not null unique,
  date_of_birth date,
  gender varchar(32),
  address text,
  emergency_name varchar(120),
  emergency_phone varchar(32),
  registration_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  name varchar(80) not null unique,
  description text not null,
  price_inr numeric(10,2) not null check (price_inr >= 0),
  duration_days integer not null check (duration_days > 0),
  features jsonb not null default '[]'::jsonb,
  trainer_sessions integer not null default 0 check (trainer_sessions >= 0),
  popular boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  plan_id uuid not null references public.membership_plans(id) on delete restrict,
  status varchar(20) not null default 'pending' check (status in ('pending','active','expired','suspended','cancelled')),
  starts_at date,
  expires_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or starts_at is null or expires_at >= starts_at)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  plan_id uuid not null references public.membership_plans(id) on delete restrict,
  membership_id uuid references public.memberships(id) on delete set null,
  amount_inr numeric(10,2) not null check (amount_inr >= 0),
  method varchar(20) not null check (method in ('upi','cash')),
  status varchar(20) not null default 'pending' check (status in ('pending','paid','rejected','failed','refunded')),
  utr varchar(80),
  proof_url text,
  receipt_number varchar(40) unique,
  verification_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_verifications (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id) on delete cascade,
  submitted_utr varchar(80),
  screenshot_url text,
  verification_status varchar(20) not null default 'pending' check (verification_status in ('pending','approved','rejected')),
  note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.trainers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  name varchar(120) not null,
  specialization varchar(160) not null,
  experience_years integer not null default 0 check (experience_years between 0 and 60),
  certifications jsonb not null default '[]'::jsonb,
  available_timings text not null default 'Weekdays · 6 AM – 9 PM',
  session_price_inr numeric(10,2) not null default 0 check (session_price_inr >= 0),
  bio text,
  photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trainer_assignments (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  unique (trainer_id, member_id)
);

create table if not exists public.trainer_availability (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  starts_at varchar(5) not null,
  ends_at varchar(5) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.trainer_bookings (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 240),
  status varchar(20) not null default 'pending' check (status in ('pending','confirmed','completed','cancelled','rejected')),
  member_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  check_in timestamptz not null default now(),
  check_out timestamptz,
  source varchar(20) not null default 'qr' check (source in ('qr','manual')),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (check_out is null or check_out >= check_in)
);

create table if not exists public.member_qr_tokens (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  equipment_code varchar(32) not null unique,
  name varchar(120) not null,
  category varchar(80) not null,
  quantity integer not null default 1 check (quantity >= 0),
  condition varchar(30) not null default 'excellent',
  status varchar(30) not null default 'available' check (status in ('available','maintenance','damaged')),
  purchase_date date,
  purchase_cost_inr numeric(10,2) not null default 0 check (purchase_cost_inr >= 0),
  next_maintenance_at date,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.equipment_maintenance (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  maintenance_date date not null,
  description text not null,
  cost_inr numeric(10,2) not null default 0 check (cost_inr >= 0),
  performed_by varchar(120),
  created_at timestamptz not null default now()
);

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  title varchar(120) not null,
  description text not null default '',
  difficulty varchar(20) not null default 'intermediate' check (difficulty in ('beginner','intermediate','advanced')),
  created_by uuid references public.profiles(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.workout_plans(id) on delete cascade,
  name varchar(120) not null,
  instructions text not null default '',
  sets integer not null default 3 check (sets between 1 and 20),
  repetitions varchar(40) not null default '12',
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  day_label varchar(32) not null default 'Day 1',
  sort_order integer not null default 0,
  media_url text
);

create table if not exists public.member_workouts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  plan_id uuid not null references public.workout_plans(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  starts_on date not null default current_date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.diet_plans (
  id uuid primary key default gen_random_uuid(),
  title varchar(120) not null,
  description text not null default '',
  meals jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.member_diet_plans (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  plan_id uuid not null references public.diet_plans(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  starts_on date not null default current_date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.fitness_assessments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  trainer_id uuid references public.trainers(id) on delete set null,
  weight_kg numeric(6,2) not null check (weight_kg > 0),
  height_cm numeric(6,2) not null check (height_cm > 0),
  bmi numeric(5,2) not null check (bmi > 0),
  body_fat_percent numeric(5,2) check (body_fat_percent between 0 and 100),
  chest_cm numeric(6,2),
  waist_cm numeric(6,2),
  hip_cm numeric(6,2),
  arm_cm numeric(6,2),
  goals text,
  assessed_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.progress_records (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg > 0),
  note text,
  photo_url text,
  consent_to_photo boolean not null default false,
  recorded_at date not null default current_date,
  created_at timestamptz not null default now(),
  check (photo_url is null or consent_to_photo = true)
);

create table if not exists public.fitness_goals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title varchar(140) not null,
  target_value numeric(8,2),
  current_value numeric(8,2),
  unit varchar(24),
  due_date date,
  status varchar(20) not null default 'active' check (status in ('active','completed','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title varchar(140) not null,
  message text not null,
  type varchar(32) not null default 'general',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.gym_settings (
  id uuid primary key default gen_random_uuid(),
  key varchar(100) not null unique,
  value text not null,
  is_public boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name varchar(120) not null,
  email varchar(255) not null,
  phone varchar(32),
  message text not null,
  status varchar(20) not null default 'new' check (status in ('new','read','replied','closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title varchar(160) not null,
  body text not null,
  published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action varchar(80) not null,
  entity_type varchar(80) not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Search, join, and dashboard indexes.
create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists sessions_profile_idx on public.sessions(profile_id);
create index if not exists sessions_expiry_idx on public.sessions(expires_at);
create index if not exists members_code_idx on public.members(member_code);
create index if not exists membership_plans_active_idx on public.membership_plans(active);
create index if not exists memberships_member_idx on public.memberships(member_id);
create index if not exists memberships_expiry_idx on public.memberships(expires_at);
create index if not exists memberships_member_status_idx on public.memberships(member_id,status,expires_at);
create index if not exists payments_member_idx on public.payments(member_id);
create index if not exists payments_status_idx on public.payments(status);
create index if not exists payments_created_idx on public.payments(created_at desc);
create index if not exists trainers_active_idx on public.trainers(active);
create index if not exists trainer_assignments_member_idx on public.trainer_assignments(member_id);
create index if not exists trainer_availability_trainer_idx on public.trainer_availability(trainer_id);
create index if not exists trainer_bookings_trainer_time_idx on public.trainer_bookings(trainer_id,starts_at);
create index if not exists trainer_bookings_member_idx on public.trainer_bookings(member_id);
create index if not exists attendance_member_checkin_idx on public.attendance(member_id,check_in desc);
create index if not exists attendance_checkin_idx on public.attendance(check_in desc);
create unique index if not exists attendance_one_open_per_member_idx on public.attendance(member_id) where check_out is null;
create index if not exists member_qr_member_idx on public.member_qr_tokens(member_id);
create index if not exists member_qr_expiry_idx on public.member_qr_tokens(expires_at);
create index if not exists equipment_status_idx on public.equipment(status);
create index if not exists equipment_maintenance_equipment_idx on public.equipment_maintenance(equipment_id);
create index if not exists workout_exercises_plan_idx on public.workout_exercises(plan_id);
create index if not exists member_workouts_member_idx on public.member_workouts(member_id);
create index if not exists member_diets_member_idx on public.member_diet_plans(member_id);
create index if not exists fitness_assessments_member_date_idx on public.fitness_assessments(member_id,assessed_at desc);
create index if not exists progress_records_member_date_idx on public.progress_records(member_id,recorded_at desc);
create index if not exists fitness_goals_member_idx on public.fitness_goals(member_id);
create index if not exists notifications_profile_created_idx on public.notifications(profile_id,created_at desc);
create index if not exists contact_messages_status_idx on public.contact_messages(status);
create index if not exists announcements_published_idx on public.announcements(published,created_at desc);
create index if not exists audit_logs_actor_created_idx on public.audit_logs(actor_id,created_at desc);

-- Database-level collision protection for pending and confirmed coach sessions.

ALTER TABLE public.trainer_bookings
ADD COLUMN IF NOT EXISTS ends_at timestamptz;

UPDATE public.trainer_bookings
SET ends_at = starts_at + make_interval(mins => duration_minutes)
WHERE ends_at IS NULL;

CREATE OR REPLACE FUNCTION public.ironcore_set_booking_end()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.ends_at := NEW.starts_at
    + make_interval(mins => NEW.duration_minutes);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ironcore_booking_end_trigger
ON public.trainer_bookings;

CREATE TRIGGER ironcore_booking_end_trigger
BEFORE INSERT OR UPDATE OF starts_at, duration_minutes
ON public.trainer_bookings
FOR EACH ROW
EXECUTE FUNCTION public.ironcore_set_booking_end();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'trainer_bookings_no_overlap'
      AND conrelid = 'public.trainer_bookings'::regclass
  ) THEN
    ALTER TABLE public.trainer_bookings
    ADD CONSTRAINT trainer_bookings_no_overlap
    EXCLUDE USING gist (
      trainer_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status IN ('pending','confirmed'));
  END IF;
END;
$$;

create or replace function public.ironcore_set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

do $$ declare table_name text; begin
  foreach table_name in array array['profiles','credentials','members','membership_plans','memberships','payments','trainers','trainer_bookings','equipment','workout_plans','diet_plans','fitness_goals','gym_settings','announcements'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', table_name);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.ironcore_set_updated_at()', table_name);
  end loop;
end $$;

create or replace function public.ironcore_set_membership_dates()
returns trigger language plpgsql set search_path = public as $$
declare duration integer;
begin
  if new.status = 'active' and (new.starts_at is null or new.expires_at is null) then
    select duration_days into duration from public.membership_plans where id = new.plan_id;
    if duration is null then raise exception 'Membership plan does not exist'; end if;
    if new.starts_at is null then new.starts_at = current_date; end if;
    if new.expires_at is null then new.expires_at = new.starts_at + duration - 1; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists calculate_membership_dates on public.memberships;
create trigger calculate_membership_dates before insert or update of status,plan_id,starts_at,expires_at on public.memberships for each row execute function public.ironcore_set_membership_dates();

create or replace function public.ironcore_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active = true limit 1;
$$;
create or replace function public.ironcore_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.ironcore_role() = 'admin', false);
$$;
create or replace function public.ironcore_is_assigned_member(target_member uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.trainer_assignments a join public.trainers t on t.id = a.trainer_id
    where a.member_id = target_member and t.profile_id = auth.uid() and t.active = true
  );
$$;

create or replace function public.ironcore_guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.active is distinct from old.active) and coalesce(auth.role(), '') <> 'service_role' and not public.ironcore_is_admin() then
    raise exception 'Only an administrator can change account role or activation';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles for each row execute function public.ironcore_guard_profile_role();

-- Trusted server-side account provisioning. Only the Supabase service-role JWT can call this RPC.
create or replace function public.ironcore_service_update_profile(
  p_user_id uuid,
  p_role text default null,
  p_active boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Supabase service role required';
  end if;
  if p_role is not null and p_role not in ('admin','member','trainer') then
    raise exception 'Invalid profile role';
  end if;
  if p_role = 'admin' and exists (
    select 1 from public.profiles where role = 'admin' and id <> p_user_id
  ) then
    raise exception 'An administrator already exists';
  end if;
  update public.profiles
     set role = coalesce(p_role, role),
         active = coalesce(p_active, active),
         updated_at = now()
   where id = p_user_id;
  if not found then raise exception 'Profile not found'; end if;
end;
$$;
revoke all on function public.ironcore_service_update_profile(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.ironcore_service_update_profile(uuid,text,boolean) to service_role;


-- Supabase Auth hook. Public sign-up always creates a member role; users cannot select admin/trainer.
create or replace function public.ironcore_create_auth_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id,email,full_name,role)
  values (new.id, lower(new.email), coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'IRONCORE Member'), 'member')
  on conflict (id) do update set email = excluded.email;
  insert into public.members(profile_id,member_code)
  values (new.id, 'IC-' || to_char(current_date,'YYYY') || '-' || upper(substr(replace(new.id::text,'-',''),1,6)))
  on conflict (profile_id) do nothing;
  return new;
end;
$$;
drop trigger if exists ironcore_auth_user_created on auth.users;
create trigger ironcore_auth_user_created after insert on auth.users for each row execute function public.ironcore_create_auth_profile();

-- Privileged payment approval: locks the pending row, prevents double approval, activates only after staff verification.
create or replace function public.ironcore_review_payment(p_payment_id uuid, p_approve boolean, p_note text default null)
returns table(payment_id uuid, membership_id uuid, receipt_number text)
language plpgsql security definer set search_path = public as $$
declare payment_row public.payments%rowtype; plan_days integer; member_profile uuid; current_expiry date; start_date date; receipt text;
begin
  if not public.ironcore_is_admin() then raise exception 'Administrator role required'; end if;
  select * into payment_row from public.payments where id = p_payment_id for update;
  if not found then raise exception 'Payment not found'; end if;
  if payment_row.status <> 'pending' then raise exception 'Payment has already been reviewed'; end if;
  if payment_row.membership_id is null then raise exception 'Payment has no linked membership'; end if;
  select profile_id into member_profile from public.members where id = payment_row.member_id;
  if p_approve then
    select duration_days into plan_days from public.membership_plans where id = payment_row.plan_id;
    select max(expires_at) into current_expiry from public.memberships where member_id = payment_row.member_id and status = 'active' and expires_at >= current_date;
    start_date = case when current_expiry is not null then current_expiry + 1 else current_date end;
    receipt = 'IC-' || to_char(current_date,'YYYYMMDD') || '-' || upper(encode(gen_random_bytes(3),'hex'));
    update public.memberships set status='active', starts_at=start_date, expires_at=start_date + plan_days - 1, updated_at=now() where id=payment_row.membership_id;
    update public.payments set status='paid', receipt_number=receipt, verification_note=nullif(left(p_note,1000),''), reviewed_by=auth.uid(), reviewed_at=now(), updated_at=now() where id=p_payment_id;
    insert into public.notifications(profile_id,title,message,type) values(member_profile,'Payment verified','Your membership payment was verified. Receipt '||receipt||' is ready.','payment');
  else
    update public.memberships set status='cancelled', updated_at=now() where id=payment_row.membership_id;
    update public.payments set status='rejected', verification_note=nullif(left(p_note,1000),''), reviewed_by=auth.uid(), reviewed_at=now(), updated_at=now() where id=p_payment_id;
    insert into public.notifications(profile_id,title,message,type) values(member_profile,'Payment needs attention','Your payment request was not approved. Please contact the front desk.','payment');
  end if;
  insert into public.payment_verifications(payment_id,submitted_utr,screenshot_url,verification_status,note,reviewed_by,reviewed_at)
  values(p_payment_id,payment_row.utr,payment_row.proof_url,case when p_approve then 'approved' else 'rejected' end,nullif(left(p_note,1000),''),auth.uid(),now())
  on conflict(payment_id) do update set verification_status=excluded.verification_status,note=excluded.note,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),case when p_approve then 'payment.paid' else 'payment.rejected' end,'payment',p_payment_id,jsonb_build_object('note',p_note,'receipt',receipt));
  return query select p_payment_id,payment_row.membership_id,receipt;
end;
$$;

-- Trusted camera/manual scanner RPC. The browser submits only its random bearer token; membership and role checks happen here.
create or replace function public.ironcore_record_attendance(p_raw_token text)
returns table(action text, attendance_id uuid, member_id uuid, member_code text, member_name text, check_in timestamptz, check_out timestamptz)
language plpgsql security definer set search_path = public as $$
declare target_id uuid; target_code text; target_name text; open_row public.attendance%rowtype;
begin
  if public.ironcore_role() not in ('admin','trainer') then raise exception 'Staff role required'; end if;
  select q.member_id,m.member_code,p.full_name into target_id,target_code,target_name
  from public.member_qr_tokens q join public.members m on m.id=q.member_id join public.profiles p on p.id=m.profile_id
  where q.token_hash=encode(digest(p_raw_token,'sha256'),'hex') and q.expires_at>now() and q.revoked_at is null limit 1;
  if target_id is null then raise exception 'QR code is invalid or expired'; end if;
  if public.ironcore_role()='trainer' and not public.ironcore_is_assigned_member(target_id) then raise exception 'Member is not assigned to this trainer'; end if;
  if not exists(select 1 from public.memberships x where x.member_id=target_id and x.status='active' and x.starts_at<=current_date and x.expires_at>=current_date) then raise exception 'Active membership required'; end if;
  select * into open_row from public.attendance a where a.member_id=target_id and a.check_out is null order by a.check_in desc limit 1 for update;
  if found then
    update public.attendance set check_out=now() where id=open_row.id returning * into open_row;
    return query select 'check-out',open_row.id,target_id,target_code,target_name,open_row.check_in,open_row.check_out;
  else
    insert into public.attendance(member_id,source,recorded_by) values(target_id,'qr',auth.uid()) returning * into open_row;
    return query select 'check-in',open_row.id,target_id,target_code,target_name,open_row.check_in,open_row.check_out;
  end if;
end;
$$;

create or replace function public.ironcore_audit_sensitive_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare record_id uuid; changed jsonb;
begin
  if tg_op='DELETE' then record_id=old.id; changed=to_jsonb(old); else record_id=new.id; changed=to_jsonb(new); end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),lower(tg_table_name)||'.'||lower(tg_op),tg_table_name,record_id,jsonb_build_object('record',changed));
  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;
drop trigger if exists audit_payment_change on public.payments;
create trigger audit_payment_change after insert or update or delete on public.payments for each row execute function public.ironcore_audit_sensitive_change();
drop trigger if exists audit_membership_change on public.memberships;
create trigger audit_membership_change after insert or update or delete on public.memberships for each row execute function public.ironcore_audit_sensitive_change();
drop trigger if exists audit_booking_change on public.trainer_bookings;
create trigger audit_booking_change after insert or update or delete on public.trainer_bookings for each row execute function public.ironcore_audit_sensitive_change();

-- All application data uses RLS. The Next.js server validates its opaque session and uses the private DATABASE_URL.
alter table public.profiles enable row level security;
alter table public.credentials enable row level security;
alter table public.sessions enable row level security;
alter table public.members enable row level security;
alter table public.membership_plans enable row level security;
alter table public.memberships enable row level security;
alter table public.payments enable row level security;
alter table public.payment_verifications enable row level security;
alter table public.trainers enable row level security;
alter table public.trainer_assignments enable row level security;
alter table public.trainer_availability enable row level security;
alter table public.trainer_bookings enable row level security;
alter table public.attendance enable row level security;
alter table public.member_qr_tokens enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_maintenance enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.member_workouts enable row level security;
alter table public.diet_plans enable row level security;
alter table public.member_diet_plans enable row level security;
alter table public.fitness_assessments enable row level security;
alter table public.progress_records enable row level security;
alter table public.fitness_goals enable row level security;
alter table public.notifications enable row level security;
alter table public.gym_settings enable row level security;
alter table public.contact_messages enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_logs enable row level security;

-- Role and ownership policies. No browser policy exists for credentials, sessions, or bearer QR token hashes.
drop policy if exists profiles_read_owner_admin_or_assigned on public.profiles;
create policy profiles_read_owner_admin_or_assigned on public.profiles for select to authenticated using (
  id=auth.uid() or public.ironcore_is_admin() or exists(select 1 from public.members m where m.profile_id=profiles.id and public.ironcore_is_assigned_member(m.id))
);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists members_read_self_staff on public.members;
create policy members_read_self_staff on public.members for select to authenticated using(profile_id=auth.uid() or public.ironcore_is_admin() or public.ironcore_is_assigned_member(id));
drop policy if exists members_update_self on public.members;
create policy members_update_self on public.members for update to authenticated using(profile_id=auth.uid()) with check(profile_id=auth.uid());
drop policy if exists members_admin_all on public.members;
create policy members_admin_all on public.members for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists membership_plans_public_read on public.membership_plans;
create policy membership_plans_public_read on public.membership_plans for select to anon,authenticated using(active or public.ironcore_is_admin());
drop policy if exists membership_plans_admin_all on public.membership_plans;
create policy membership_plans_admin_all on public.membership_plans for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists memberships_read_owner_staff on public.memberships;
create policy memberships_read_owner_staff on public.memberships for select to authenticated using(exists(select 1 from public.members m where m.id=memberships.member_id and (m.profile_id=auth.uid() or public.ironcore_is_admin() or public.ironcore_is_assigned_member(m.id))));
drop policy if exists memberships_admin_all on public.memberships;
create policy memberships_admin_all on public.memberships for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists payments_read_owner_admin on public.payments;
create policy payments_read_owner_admin on public.payments for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=payments.member_id and m.profile_id=auth.uid()));
drop policy if exists payments_insert_member_pending on public.payments;
create policy payments_insert_member_pending on public.payments for insert to authenticated with check(status='pending' and reviewed_by is null and reviewed_at is null and receipt_number is null and amount_inr=(select p.price_inr from public.membership_plans p where p.id=plan_id and p.active=true) and exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()));
drop policy if exists payments_admin_all on public.payments;
create policy payments_admin_all on public.payments for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists payment_verifications_read_owner_admin on public.payment_verifications;
create policy payment_verifications_read_owner_admin on public.payment_verifications for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.payments p join public.members m on m.id=p.member_id where p.id=payment_id and m.profile_id=auth.uid()));
drop policy if exists payment_verifications_admin_all on public.payment_verifications;
create policy payment_verifications_admin_all on public.payment_verifications for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists trainers_public_read on public.trainers;
create policy trainers_public_read on public.trainers for select to anon,authenticated using(active or profile_id=auth.uid() or public.ironcore_is_admin());
drop policy if exists trainers_admin_all on public.trainers;
create policy trainers_admin_all on public.trainers for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists trainer_assignments_read_related on public.trainer_assignments;
create policy trainer_assignments_read_related on public.trainer_assignments for select to authenticated using(public.ironcore_is_admin() or public.ironcore_is_assigned_member(member_id) or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()));
drop policy if exists trainer_assignments_admin_all on public.trainer_assignments;
create policy trainer_assignments_admin_all on public.trainer_assignments for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists trainer_availability_public_read on public.trainer_availability;
create policy trainer_availability_public_read on public.trainer_availability for select to anon,authenticated using(active or public.ironcore_is_admin());
drop policy if exists trainer_availability_admin_all on public.trainer_availability;
create policy trainer_availability_admin_all on public.trainer_availability for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists trainer_bookings_read_related on public.trainer_bookings;
create policy trainer_bookings_read_related on public.trainer_bookings for select to authenticated using(public.ironcore_is_admin() or (exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid())) or exists(select 1 from public.trainers t where t.id=trainer_id and t.profile_id=auth.uid()));
drop policy if exists trainer_bookings_member_insert on public.trainer_bookings;
create policy trainer_bookings_member_insert on public.trainer_bookings for insert to authenticated with check(status='pending' and exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) and exists(select 1 from public.memberships x where x.member_id=member_id and x.status='active' and x.starts_at<=current_date and x.expires_at>=current_date));
drop policy if exists trainer_bookings_admin_all on public.trainer_bookings;
create policy trainer_bookings_admin_all on public.trainer_bookings for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists attendance_read_related on public.attendance;
create policy attendance_read_related on public.attendance for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists attendance_admin_insert on public.attendance;
create policy attendance_admin_insert on public.attendance for insert to authenticated with check(public.ironcore_is_admin());
drop policy if exists attendance_admin_update on public.attendance;
create policy attendance_admin_update on public.attendance for update to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists equipment_admin_all on public.equipment;
create policy equipment_admin_all on public.equipment for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());
drop policy if exists equipment_maintenance_admin_all on public.equipment_maintenance;
create policy equipment_maintenance_admin_all on public.equipment_maintenance for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists workout_plans_read_assigned on public.workout_plans;
create policy workout_plans_read_assigned on public.workout_plans for select to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer' or exists(select 1 from public.member_workouts a join public.members m on m.id=a.member_id where a.plan_id=workout_plans.id and a.active and m.profile_id=auth.uid()));
drop policy if exists workout_plans_staff_write on public.workout_plans;
create policy workout_plans_staff_write on public.workout_plans for all to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer') with check(public.ironcore_is_admin() or public.ironcore_role()='trainer');
drop policy if exists workout_exercises_read_assigned on public.workout_exercises;
create policy workout_exercises_read_assigned on public.workout_exercises for select to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer' or exists(select 1 from public.member_workouts a join public.members m on m.id=a.member_id where a.plan_id=workout_exercises.plan_id and a.active and m.profile_id=auth.uid()));
drop policy if exists workout_exercises_staff_write on public.workout_exercises;
create policy workout_exercises_staff_write on public.workout_exercises for all to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer') with check(public.ironcore_is_admin() or public.ironcore_role()='trainer');
drop policy if exists member_workouts_read_related on public.member_workouts;
create policy member_workouts_read_related on public.member_workouts for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists member_workouts_staff_write on public.member_workouts;
create policy member_workouts_staff_write on public.member_workouts for all to authenticated using(public.ironcore_is_admin() or (public.ironcore_role()='trainer' and public.ironcore_is_assigned_member(member_id))) with check(public.ironcore_is_admin() or (public.ironcore_role()='trainer' and public.ironcore_is_assigned_member(member_id)));

drop policy if exists diet_plans_read_assigned on public.diet_plans;
create policy diet_plans_read_assigned on public.diet_plans for select to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer' or exists(select 1 from public.member_diet_plans a join public.members m on m.id=a.member_id where a.plan_id=diet_plans.id and a.active and m.profile_id=auth.uid()));
drop policy if exists diet_plans_staff_write on public.diet_plans;
create policy diet_plans_staff_write on public.diet_plans for all to authenticated using(public.ironcore_is_admin() or public.ironcore_role()='trainer') with check(public.ironcore_is_admin() or public.ironcore_role()='trainer');
drop policy if exists member_diet_plans_read_related on public.member_diet_plans;
create policy member_diet_plans_read_related on public.member_diet_plans for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists member_diet_plans_staff_write on public.member_diet_plans;
create policy member_diet_plans_staff_write on public.member_diet_plans for all to authenticated using(public.ironcore_is_admin() or (public.ironcore_role()='trainer' and public.ironcore_is_assigned_member(member_id))) with check(public.ironcore_is_admin() or (public.ironcore_role()='trainer' and public.ironcore_is_assigned_member(member_id)));

drop policy if exists fitness_assessments_read_related on public.fitness_assessments;
create policy fitness_assessments_read_related on public.fitness_assessments for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists fitness_assessments_staff_insert on public.fitness_assessments;
create policy fitness_assessments_staff_insert on public.fitness_assessments for insert to authenticated with check(public.ironcore_is_admin() or (public.ironcore_role()='trainer' and public.ironcore_is_assigned_member(member_id)));
drop policy if exists fitness_assessments_admin_update on public.fitness_assessments;
create policy fitness_assessments_admin_update on public.fitness_assessments for update to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists progress_records_read_related on public.progress_records;
create policy progress_records_read_related on public.progress_records for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists progress_records_owner_insert on public.progress_records;
create policy progress_records_owner_insert on public.progress_records for insert to authenticated with check(exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) and (photo_url is null or consent_to_photo));
drop policy if exists progress_records_admin_update on public.progress_records;
create policy progress_records_admin_update on public.progress_records for update to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists fitness_goals_read_related on public.fitness_goals;
create policy fitness_goals_read_related on public.fitness_goals for select to authenticated using(public.ironcore_is_admin() or exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_assigned_member(member_id));
drop policy if exists fitness_goals_owner_write on public.fitness_goals;
create policy fitness_goals_owner_write on public.fitness_goals for all to authenticated using(exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_admin()) with check(exists(select 1 from public.members m where m.id=member_id and m.profile_id=auth.uid()) or public.ironcore_is_admin());

drop policy if exists notifications_read_self on public.notifications;
create policy notifications_read_self on public.notifications for select to authenticated using(profile_id=auth.uid() or public.ironcore_is_admin());
drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications for update to authenticated using(profile_id=auth.uid() or public.ironcore_is_admin()) with check(profile_id=auth.uid() or public.ironcore_is_admin());
drop policy if exists gym_settings_public_read on public.gym_settings;
create policy gym_settings_public_read on public.gym_settings for select to anon,authenticated using(is_public or public.ironcore_is_admin());
drop policy if exists gym_settings_admin_write on public.gym_settings;
create policy gym_settings_admin_write on public.gym_settings for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists contact_messages_public_insert on public.contact_messages;
create policy contact_messages_public_insert on public.contact_messages for insert to anon,authenticated with check(length(trim(name))>=2 and length(trim(message))>=10 and length(email)<=255);
drop policy if exists contact_messages_admin_read on public.contact_messages;
create policy contact_messages_admin_read on public.contact_messages for select to authenticated using(public.ironcore_is_admin());
drop policy if exists contact_messages_admin_update on public.contact_messages;
create policy contact_messages_admin_update on public.contact_messages for update to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());

drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read on public.announcements for select to anon,authenticated using(published or public.ironcore_is_admin());
drop policy if exists announcements_admin_all on public.announcements;
create policy announcements_admin_all on public.announcements for all to authenticated using(public.ironcore_is_admin()) with check(public.ironcore_is_admin());
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using(public.ironcore_is_admin());
drop policy if exists audit_logs_admin_insert on public.audit_logs;
create policy audit_logs_admin_insert on public.audit_logs for insert to authenticated with check(public.ironcore_is_admin());

-- Public media only where intended. Personal progress and payment proof buckets remain private.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('profile-photos','profile-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
  ('trainer-photos','trainer-photos',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('equipment-images','equipment-images',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('workout-images','workout-images',false,10485760,array['image/jpeg','image/png','image/webp']),
  ('workout-videos','workout-videos',false,52428800,array['video/mp4','video/webm']),
  ('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp']),
  ('gym-gallery','gym-gallery',true,10485760,array['image/jpeg','image/png','image/webp']),
  ('gym-qr-code','gym-qr-code',true,5242880,array['image/png','image/svg+xml']),
  ('fitness-progress-photos','fitness-progress-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Public read trainer and equipment media" on storage.objects;
create policy "Public read trainer and equipment media" on storage.objects for select to anon,authenticated using(bucket_id in ('trainer-photos','equipment-images','gym-gallery','gym-qr-code'));
drop policy if exists "Admin upload public gym media" on storage.objects;
create policy "Admin upload public gym media" on storage.objects for insert to authenticated with check(bucket_id in ('trainer-photos','equipment-images','gym-gallery','gym-qr-code') and public.ironcore_is_admin());
drop policy if exists "Admin update public gym media" on storage.objects;
create policy "Admin update public gym media" on storage.objects for update to authenticated using(bucket_id in ('trainer-photos','equipment-images','gym-gallery','gym-qr-code') and public.ironcore_is_admin()) with check(bucket_id in ('trainer-photos','equipment-images','gym-gallery','gym-qr-code') and public.ironcore_is_admin());
drop policy if exists "Admin delete public gym media" on storage.objects;
create policy "Admin delete public gym media" on storage.objects for delete to authenticated using(bucket_id in ('trainer-photos','equipment-images','gym-gallery','gym-qr-code') and public.ironcore_is_admin());
drop policy if exists "Owner upload profile photo" on storage.objects;
create policy "Owner upload profile photo" on storage.objects for insert to authenticated with check(bucket_id='profile-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Owner read profile photo" on storage.objects;
create policy "Owner read profile photo" on storage.objects for select to authenticated using(bucket_id='profile-photos' and ((storage.foldername(name))[1]=auth.uid()::text or public.ironcore_is_admin()));
drop policy if exists "Owner update profile photo" on storage.objects;
create policy "Owner update profile photo" on storage.objects for update to authenticated using(bucket_id='profile-photos' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='profile-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Owner upload payment proof" on storage.objects;
create policy "Owner upload payment proof" on storage.objects for insert to authenticated with check(bucket_id='payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Owner read payment proof" on storage.objects;
create policy "Owner read payment proof" on storage.objects for select to authenticated using(bucket_id='payment-proofs' and ((storage.foldername(name))[1]=auth.uid()::text or public.ironcore_is_admin()));
drop policy if exists "Owner update payment proof" on storage.objects;
create policy "Owner update payment proof" on storage.objects for update to authenticated using(bucket_id='payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Owner upload progress photo" on storage.objects;
create policy "Owner upload progress photo" on storage.objects for insert to authenticated with check(bucket_id='fitness-progress-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Owner or assigned trainer read progress photo" on storage.objects;
create policy "Owner or assigned trainer read progress photo" on storage.objects for select to authenticated using(bucket_id='fitness-progress-photos' and ((storage.foldername(name))[1]=auth.uid()::text or public.ironcore_is_admin()));
drop policy if exists "Admin workout media management" on storage.objects;
create policy "Admin workout media management" on storage.objects for all to authenticated using(bucket_id in ('workout-images','workout-videos') and (public.ironcore_is_admin() or public.ironcore_role()='trainer')) with check(bucket_id in ('workout-images','workout-videos') and (public.ironcore_is_admin() or public.ironcore_role()='trainer'));

-- Analytics views are security-invoker views so source-table RLS remains effective.
create or replace view public.ironcore_revenue_daily with (security_invoker=true) as
  select date_trunc('day',created_at)::date as day, method, count(*)::bigint as payments, coalesce(sum(amount_inr),0)::numeric(12,2) as revenue_inr
  from public.payments where status='paid' group by 1,2;
create or replace view public.ironcore_membership_analytics with (security_invoker=true) as
  select p.id as plan_id,p.name as plan_name,count(m.id)::bigint as membership_count,
    count(m.id) filter(where m.status='active' and m.starts_at<=current_date and m.expires_at>=current_date)::bigint as active_count,
    count(m.id) filter(where m.status='expired' or (m.status='active' and m.expires_at<current_date))::bigint as expired_count
  from public.membership_plans p left join public.memberships m on m.plan_id=p.id group by p.id,p.name;
create or replace view public.ironcore_attendance_daily with (security_invoker=true) as
  select date_trunc('day',check_in)::date as day,count(*)::bigint as visits,count(distinct member_id)::bigint as unique_members
  from public.attendance group by 1;
create or replace view public.ironcore_trainer_booking_analytics with (security_invoker=true) as
  select t.id as trainer_id,t.name,count(b.id)::bigint as sessions,
    count(b.id) filter(where b.status='completed')::bigint as completed,
    count(b.id) filter(where b.status='pending')::bigint as pending
  from public.trainers t left join public.trainer_bookings b on b.trainer_id=t.id group by t.id,t.name;

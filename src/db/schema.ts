import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("member"),
    phone: varchar("phone", { length: 32 }),
    photoUrl: text("photo_url"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("profiles_role_check", sql`${t.role} in ('admin', 'member', 'trainer')`), index("profiles_role_idx").on(t.role)],
);

export const credentials = pgTable("credentials", {
  profileId: uuid("profile_id").primaryKey().references(() => profiles.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_profile_idx").on(t.profileId), index("sessions_expiry_idx").on(t.expiresAt)],
);

export const members = pgTable(
  "members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().unique().references(() => profiles.id, { onDelete: "cascade" }),
    memberCode: varchar("member_code", { length: 24 }).notNull().unique(),
    dateOfBirth: date("date_of_birth"),
    gender: varchar("gender", { length: 32 }),
    address: text("address"),
    emergencyName: varchar("emergency_name", { length: 120 }),
    emergencyPhone: varchar("emergency_phone", { length: 32 }),
    registrationDate: date("registration_date").notNull().defaultNow(),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("members_code_idx").on(t.memberCode)],
);

export const membershipPlans = pgTable(
  "membership_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull().unique(),
    description: text("description").notNull(),
    priceInr: numeric("price_inr", { precision: 10, scale: 2 }).notNull(),
    durationDays: integer("duration_days").notNull(),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    trainerSessions: integer("trainer_sessions").notNull().default(0),
    popular: boolean("popular").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("membership_plans_price_check", sql`${t.priceInr} >= 0`), check("membership_plans_duration_check", sql`${t.durationDays} > 0`), index("membership_plans_active_idx").on(t.active)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
    planId: uuid("plan_id").notNull().references(() => membershipPlans.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    startsAt: date("starts_at"),
    expiresAt: date("expires_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("memberships_status_check", sql`${t.status} in ('pending', 'active', 'expired', 'suspended', 'cancelled')`), index("memberships_member_idx").on(t.memberId), index("memberships_expiry_idx").on(t.expiresAt)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
    planId: uuid("plan_id").notNull().references(() => membershipPlans.id, { onDelete: "restrict" }),
    membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "set null" }),
    amountInr: numeric("amount_inr", { precision: 10, scale: 2 }).notNull(),
    method: varchar("method", { length: 20 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    utr: varchar("utr", { length: 80 }),
    proofUrl: text("proof_url"),
    receiptNumber: varchar("receipt_number", { length: 40 }).unique(),
    verificationNote: text("verification_note"),
    reviewedBy: uuid("reviewed_by").references(() => profiles.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("payments_method_check", sql`${t.method} in ('upi', 'cash')`), check("payments_status_check", sql`${t.status} in ('pending', 'paid', 'rejected', 'failed', 'refunded')`), check("payments_amount_check", sql`${t.amountInr} >= 0`), index("payments_member_idx").on(t.memberId), index("payments_status_idx").on(t.status), index("payments_created_idx").on(t.createdAt)],
);

export const paymentVerifications = pgTable("payment_verifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  paymentId: uuid("payment_id").notNull().unique().references(() => payments.id, { onDelete: "cascade" }),
  submittedUtr: varchar("submitted_utr", { length: 80 }),
  screenshotUrl: text("screenshot_url"),
  verificationStatus: varchar("verification_status", { length: 20 }).notNull().default("pending"),
  note: text("note"),
  reviewedBy: uuid("reviewed_by").references(() => profiles.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [check("payment_verification_status_check", sql`${t.verificationStatus} in ('pending', 'approved', 'rejected')`)]);

export const trainers = pgTable(
  "trainers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").unique().references(() => profiles.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    specialization: varchar("specialization", { length: 160 }).notNull(),
    experienceYears: integer("experience_years").notNull().default(0),
    certifications: jsonb("certifications").$type<string[]>().notNull().default([]),
    availableTimings: text("available_timings").notNull().default("Weekdays · 6 AM – 9 PM"),
    sessionPriceInr: numeric("session_price_inr", { precision: 10, scale: 2 }).notNull().default("0"),
    bio: text("bio"),
    photoUrl: text("photo_url"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("trainers_active_idx").on(t.active)],
);

export const trainerAssignments = pgTable("trainer_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  trainerId: uuid("trainer_id").notNull().references(() => trainers.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("trainer_member_unique").on(t.trainerId, t.memberId), index("trainer_assignments_member_idx").on(t.memberId)]);

export const trainerAvailability = pgTable("trainer_availability", {
  id: uuid("id").defaultRandom().primaryKey(),
  trainerId: uuid("trainer_id").notNull().references(() => trainers.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(),
  startsAt: varchar("starts_at", { length: 5 }).notNull(),
  endsAt: varchar("ends_at", { length: 5 }).notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [check("trainer_availability_day_check", sql`${t.dayOfWeek} between 0 and 6`), index("trainer_availability_trainer_idx").on(t.trainerId)]);

export const trainerBookings = pgTable(
  "trainer_bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    trainerId: uuid("trainer_id").notNull().references(() => trainers.id, { onDelete: "restrict" }),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    memberNote: text("member_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("trainer_bookings_status_check", sql`${t.status} in ('pending', 'confirmed', 'completed', 'cancelled', 'rejected')`), check("trainer_bookings_duration_check", sql`${t.durationMinutes} between 15 and 240`), index("trainer_bookings_trainer_time_idx").on(t.trainerId, t.startsAt), index("trainer_bookings_member_idx").on(t.memberId)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
    checkIn: timestamp("check_in", { withTimezone: true }).defaultNow().notNull(),
    checkOut: timestamp("check_out", { withTimezone: true }),
    source: varchar("source", { length: 20 }).notNull().default("qr"),
    recordedBy: uuid("recorded_by").references(() => profiles.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [check("attendance_source_check", sql`${t.source} in ('qr', 'manual')`), index("attendance_member_checkin_idx").on(t.memberId, t.checkIn), index("attendance_checkin_idx").on(t.checkIn)],
);

export const memberQrTokens = pgTable("member_qr_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("member_qr_member_idx").on(t.memberId), index("member_qr_expiry_idx").on(t.expiresAt)]);

export const equipment = pgTable(
  "equipment",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    equipmentCode: varchar("equipment_code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    quantity: integer("quantity").notNull().default(1),
    condition: varchar("condition", { length: 30 }).notNull().default("excellent"),
    status: varchar("status", { length: 30 }).notNull().default("available"),
    purchaseDate: date("purchase_date"),
    purchaseCostInr: numeric("purchase_cost_inr", { precision: 10, scale: 2 }).notNull().default("0"),
    nextMaintenanceAt: date("next_maintenance_at"),
    imageUrl: text("image_url"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("equipment_quantity_check", sql`${t.quantity} >= 0`), check("equipment_status_check", sql`${t.status} in ('available', 'maintenance', 'damaged')`), index("equipment_status_idx").on(t.status)],
);

export const equipmentMaintenance = pgTable("equipment_maintenance", {
  id: uuid("id").defaultRandom().primaryKey(),
  equipmentId: uuid("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
  maintenanceDate: date("maintenance_date").notNull(),
  description: text("description").notNull(),
  costInr: numeric("cost_inr", { precision: 10, scale: 2 }).notNull().default("0"),
  performedBy: varchar("performed_by", { length: 120 }),
  createdAt: createdAt(),
}, (t) => [index("equipment_maintenance_equipment_idx").on(t.equipmentId)]);

export const workoutPlans = pgTable("workout_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  difficulty: varchar("difficulty", { length: 20 }).notNull().default("intermediate"),
  createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check("workout_difficulty_check", sql`${t.difficulty} in ('beginner', 'intermediate', 'advanced')`)]);

export const workoutExercises = pgTable("workout_exercises", {
  id: uuid("id").defaultRandom().primaryKey(),
  planId: uuid("plan_id").notNull().references(() => workoutPlans.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  instructions: text("instructions").notNull().default(""),
  sets: integer("sets").notNull().default(3),
  repetitions: varchar("repetitions", { length: 40 }).notNull().default("12"),
  durationMinutes: integer("duration_minutes").notNull().default(0),
  dayLabel: varchar("day_label", { length: 32 }).notNull().default("Day 1"),
  sortOrder: integer("sort_order").notNull().default(0),
  mediaUrl: text("media_url"),
}, (t) => [index("workout_exercises_plan_idx").on(t.planId)]);

export const memberWorkouts = pgTable("member_workouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").notNull().references(() => workoutPlans.id, { onDelete: "restrict" }),
  assignedBy: uuid("assigned_by").references(() => profiles.id, { onDelete: "set null" }),
  startsOn: date("starts_on").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [index("member_workouts_member_idx").on(t.memberId)]);

export const dietPlans = pgTable("diet_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  meals: jsonb("meals").$type<{ name: string; time: string; items: string; calories: number; protein: number; carbs: number; fat: number }[]>().notNull().default([]),
  createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const memberDietPlans = pgTable("member_diet_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").notNull().references(() => dietPlans.id, { onDelete: "restrict" }),
  assignedBy: uuid("assigned_by").references(() => profiles.id, { onDelete: "set null" }),
  startsOn: date("starts_on").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [index("member_diets_member_idx").on(t.memberId)]);

export const fitnessAssessments = pgTable(
  "fitness_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    trainerId: uuid("trainer_id").references(() => trainers.id, { onDelete: "set null" }),
    weightKg: numeric("weight_kg", { precision: 6, scale: 2 }).notNull(),
    heightCm: numeric("height_cm", { precision: 6, scale: 2 }).notNull(),
    bmi: numeric("bmi", { precision: 5, scale: 2 }).notNull(),
    bodyFatPercent: numeric("body_fat_percent", { precision: 5, scale: 2 }),
    chestCm: numeric("chest_cm", { precision: 6, scale: 2 }),
    waistCm: numeric("waist_cm", { precision: 6, scale: 2 }),
    hipCm: numeric("hip_cm", { precision: 6, scale: 2 }),
    armCm: numeric("arm_cm", { precision: 6, scale: 2 }),
    goals: text("goals"),
    assessedAt: date("assessed_at").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [check("fitness_weight_check", sql`${t.weightKg} > 0`), check("fitness_height_check", sql`${t.heightCm} > 0`), index("fitness_assessments_member_date_idx").on(t.memberId, t.assessedAt)],
);

export const progressRecords = pgTable("progress_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  weightKg: numeric("weight_kg", { precision: 6, scale: 2 }),
  note: text("note"),
  photoUrl: text("photo_url"),
  consentToPhoto: boolean("consent_to_photo").notNull().default(false),
  recordedAt: date("recorded_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [index("progress_records_member_date_idx").on(t.memberId, t.recordedAt)]);

export const fitnessGoals = pgTable("fitness_goals", {
  id: uuid("id").defaultRandom().primaryKey(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 140 }).notNull(),
  targetValue: numeric("target_value", { precision: 8, scale: 2 }),
  currentValue: numeric("current_value", { precision: 8, scale: 2 }),
  unit: varchar("unit", { length: 24 }),
  dueDate: date("due_date"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check("fitness_goals_status_check", sql`${t.status} in ('active', 'completed', 'paused')`), index("fitness_goals_member_idx").on(t.memberId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  profileId: uuid("profile_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 140 }).notNull(),
  message: text("message").notNull(),
  type: varchar("type", { length: 32 }).notNull().default("general"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("notifications_profile_created_idx").on(t.profileId, t.createdAt)]);

export const gymSettings = pgTable("gym_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value").notNull(),
  isPublic: boolean("is_public").notNull().default(false),
  updatedBy: uuid("updated_by").references(() => profiles.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const contactMessages = pgTable("contact_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  message: text("message").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("new"),
  createdAt: createdAt(),
}, (t) => [index("contact_messages_status_idx").on(t.status)]);

export const announcements = pgTable("announcements", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body").notNull(),
  published: boolean("published").notNull().default(true),
  createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("announcements_published_idx").on(t.published, t.createdAt)]);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entity_type", { length: 80 }).notNull(),
  entityId: uuid("entity_id"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("audit_logs_actor_created_idx").on(t.actorId, t.createdAt)]);

export const schemaTables = {
  profiles,
  credentials,
  sessions,
  members,
  membershipPlans,
  memberships,
  payments,
  paymentVerifications,
  trainers,
  trainerAssignments,
  trainerAvailability,
  trainerBookings,
  attendance,
  memberQrTokens,
  equipment,
  equipmentMaintenance,
  workoutPlans,
  workoutExercises,
  memberWorkouts,
  dietPlans,
  memberDietPlans,
  fitnessAssessments,
  progressRecords,
  fitnessGoals,
  notifications,
  gymSettings,
  contactMessages,
  announcements,
  auditLogs,
};

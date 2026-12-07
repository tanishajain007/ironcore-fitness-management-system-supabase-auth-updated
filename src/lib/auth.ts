import "server-only";
import { and, eq } from "drizzle-orm";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { db } from "@/db";
import { members, profiles, trainers, notifications } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole = "admin" | "member" | "trainer";
export type AppProfile = {
  id: string; fullName: string; email: string; role: AppRole; phone: string | null; photoUrl: string | null;
  memberId?: string; memberCode?: string; trainerId?: string;
};

export async function getCurrentProfile(): Promise<AppProfile | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const rows = await db.select({
    id: profiles.id, fullName: profiles.fullName, email: profiles.email, role: profiles.role,
    phone: profiles.phone, photoUrl: profiles.photoUrl, active: profiles.active, memberId: members.id,
    memberCode: members.memberCode, trainerId: trainers.id
  })
    .from(profiles).leftJoin(members, eq(members.profileId, profiles.id)).leftJoin(trainers, eq(trainers.profileId, profiles.id))
    .where(and(eq(profiles.id, user.id), eq(profiles.active, true))).limit(1);
  const row = rows[0];
  if (!row || !["admin", "member", "trainer"].includes(row.role)) return null;
  return {
    id: row.id, fullName: row.fullName, email: row.email, role: row.role as AppRole, phone: row.phone, photoUrl: row.photoUrl,
    ...(row.memberId ? { memberId: row.memberId, memberCode: row.memberCode ?? undefined } : {}),
    ...(row.trainerId ? { trainerId: row.trainerId } : {})
  };
}

export async function requireUser(roles?: AppRole[]) {
  const user = await getCurrentProfile();
  if (!user) throw new AuthError("Please sign in to continue.", 401);
  if (roles && !roles.includes(user.role)) throw new AuthError("You do not have permission to do that.", 403);
  return user;
}

export async function clearSession() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) { super(message); this.name = "AuthError"; this.status = status; }
}

export function safeEqual(left: string, right: string) {
  // Constant-time comparison for the one-time bootstrap token.
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createMemberCode() {
  return `IC-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function addNotification(profileId: string, title: string, message: string, type = "general") {
  await db.insert(notifications).values({ profileId, title, message, type });
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

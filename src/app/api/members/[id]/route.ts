import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, attendance, members, memberships, payments, profiles, trainerAssignments, trainerBookings } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const [member] = await db.select({ member: members, profile: profiles }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id)).where(eq(members.id, id)).limit(1);
    if (!member) return Response.json({ error: "Member not found." }, { status: 404 });
    if (user.role === "member" && user.memberId !== id) return Response.json({ error: "You can only view your own profile." }, { status: 403 });
    if (user.role === "trainer") {
      const assigned = await db.select({ id: trainerAssignments.id }).from(trainerAssignments).where(and(eq(trainerAssignments.trainerId, user.trainerId ?? ""), eq(trainerAssignments.memberId, id))).limit(1);
      if (!assigned.length) return Response.json({ error: "This member is not assigned to you." }, { status: 403 });
    }
    const [membershipHistory, paymentHistory, visits, bookings] = await Promise.all([
      db.select({ membership: memberships, planName: (await import("@/db/schema")).membershipPlans.name }).from(memberships).innerJoin((await import("@/db/schema")).membershipPlans, eq(memberships.planId, (await import("@/db/schema")).membershipPlans.id)).where(eq(memberships.memberId, id)),
      db.select({ id: payments.id, amountInr: payments.amountInr, status: payments.status, method: payments.method, receiptNumber: payments.receiptNumber, createdAt: payments.createdAt }).from(payments).where(eq(payments.memberId, id)),
      db.select().from(attendance).where(eq(attendance.memberId, id)).limit(100),
      db.select().from(trainerBookings).where(eq(trainerBookings.memberId, id)).limit(100),
    ]);
    return Response.json({ member, memberships: membershipHistory, payments: paymentHistory, attendance: visits, bookings });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Member record is unavailable." }, { status });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const admin = await requireUser(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const [member] = await db.select({ id: members.id, profileId: members.profileId }).from(members).where(eq(members.id, id)).limit(1);
    if (!member) return Response.json({ error: "Member not found." }, { status: 404 });
    const profileUpdate: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.fullName === "string") profileUpdate.fullName = body.fullName.trim().slice(0, 120);
    if (typeof body.phone === "string") profileUpdate.phone = body.phone.trim().slice(0, 32) || null;

    await db.update(profiles).set(profileUpdate).where(eq(profiles.id, member.profileId));
    if (typeof body.active === "boolean") {
      const adminClient = createSupabaseAdminClient();
      const { error: profileAccessError } = await adminClient.rpc("ironcore_service_update_profile", { p_user_id: member.profileId, p_role: null, p_active: body.active });
      if (profileAccessError) throw profileAccessError;
    }
    const memberUpdate: Partial<typeof members.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.gender === "string") memberUpdate.gender = body.gender.slice(0, 32) || null;
    if (typeof body.address === "string") memberUpdate.address = body.address.slice(0, 500) || null;
    if (typeof body.emergencyName === "string") memberUpdate.emergencyName = body.emergencyName.slice(0, 120) || null;
    if (typeof body.emergencyPhone === "string") memberUpdate.emergencyPhone = body.emergencyPhone.slice(0, 32) || null;
    await db.update(members).set(memberUpdate).where(eq(members.id, id));
    if (typeof body.active === "boolean") {
      const adminClient = createSupabaseAdminClient();
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(member.profileId, { ban_duration: body.active ? "none" : "876000h" });
      if (authUpdateError) throw authUpdateError;
    }
    await db.insert(auditLogs).values({ actorId: admin.id, action: body.active === false ? "member.deactivated" : body.active === true ? "member.reactivated" : "member.updated", entityType: "member", entityId: id, details: { active: body.active } });
    return Response.json({ ok: true, message: body.active === false ? "Member deactivated. Financial and membership history has been preserved." : "Member profile updated." });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update this member." }, { status });
  }
}

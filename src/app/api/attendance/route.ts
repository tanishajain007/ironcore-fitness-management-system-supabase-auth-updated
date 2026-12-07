import { and, desc, eq, gt, gte, inArray, isNull } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { attendance, memberQrTokens, memberships, members, notifications, profiles, trainerAssignments, trainers } from "@/db/schema";
import { hashToken, requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role === "member" && user.memberId) {
      const rows = await db.select().from(attendance).where(eq(attendance.memberId, user.memberId)).orderBy(desc(attendance.checkIn)).limit(100);
      return Response.json({ attendance: rows });
    }
    if (user.role === "admin") {
      const rows = await db.select({ id: attendance.id, checkIn: attendance.checkIn, checkOut: attendance.checkOut, source: attendance.source, memberId: members.id, memberCode: members.memberCode, memberName: profiles.fullName }).from(attendance).innerJoin(members, eq(attendance.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).orderBy(desc(attendance.checkIn)).limit(200);
      return Response.json({ attendance: rows });
    }
    if (user.role === "trainer" && user.trainerId) {
      const assigned = await db.select({ memberId: trainerAssignments.memberId }).from(trainerAssignments).where(eq(trainerAssignments.trainerId, user.trainerId));
      const ids = assigned.map((row) => row.memberId);
      if (!ids.length) return Response.json({ attendance: [] });
      const rows = await db.select({ id: attendance.id, memberId: attendance.memberId, checkIn: attendance.checkIn, checkOut: attendance.checkOut }).from(attendance).where(inArray(attendance.memberId, ids)).orderBy(desc(attendance.checkIn)).limit(100);
      return Response.json({ attendance: rows });
    }
    return Response.json({ error: "Attendance is unavailable for this account." }, { status: 403 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Attendance history is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireUser(["member"]);
    if (!actor.memberId) return Response.json({ error: "Member profile is not available." }, { status: 409 });
    const active = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.memberId, actor.memberId), eq(memberships.status, "active"), gte(memberships.expiresAt, new Date().toISOString().slice(0, 10)))).limit(1);
    if (!active.length) return Response.json({ error: "An active membership is required for check-in." }, { status: 403 });
    const rawToken = randomBytes(32).toString("base64url");
    await db.update(memberQrTokens).set({ revokedAt: new Date() }).where(and(eq(memberQrTokens.memberId, actor.memberId), isNull(memberQrTokens.revokedAt)));
    await db.insert(memberQrTokens).values({ memberId: actor.memberId, tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    return Response.json({ token: rawToken, expiresInDays: 7, message: "QR token created. It contains no personal information and expires in seven days." }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not create an attendance QR code." }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireUser(["admin", "trainer"]);
    const body = await request.json();
    const rawToken = String(body.token ?? "").trim();
    if (rawToken.length < 20 || rawToken.length > 120) return Response.json({ error: "Scan or enter a valid member QR token." }, { status: 400 });
    const rows = await db.select({ memberId: memberQrTokens.memberId, profileId: profiles.id, memberCode: members.memberCode, memberName: profiles.fullName }).from(memberQrTokens).innerJoin(members, eq(memberQrTokens.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(and(eq(memberQrTokens.tokenHash, hashToken(rawToken)), gt(memberQrTokens.expiresAt, new Date()), isNull(memberQrTokens.revokedAt))).limit(1);
    const target = rows[0];
    if (!target) return Response.json({ error: "This QR code is invalid, expired, or has been replaced." }, { status: 404 });
    if (actor.role === "trainer" && actor.trainerId) {
      const assigned = await db.select({ id: trainerAssignments.id }).from(trainerAssignments).where(and(eq(trainerAssignments.trainerId, actor.trainerId), eq(trainerAssignments.memberId, target.memberId))).limit(1);
      if (!assigned.length) return Response.json({ error: "You are not assigned to this member." }, { status: 403 });
    }
    const active = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.memberId, target.memberId), eq(memberships.status, "active"), gte(memberships.expiresAt, new Date().toISOString().slice(0, 10)))).limit(1);
    if (!active.length) return Response.json({ error: "Membership is expired or inactive. Attendance was not recorded." }, { status: 403 });

    const checkin = await db.transaction(async (tx) => {
      const [open] = await tx.select().from(attendance).where(and(eq(attendance.memberId, target.memberId), isNull(attendance.checkOut))).orderBy(desc(attendance.checkIn)).limit(1);
      if (open) {
        const [updated] = await tx.update(attendance).set({ checkOut: new Date() }).where(and(eq(attendance.id, open.id), isNull(attendance.checkOut))).returning();
        if (!updated) throw Object.assign(new Error("Attendance changed while this code was scanned. Please scan again."), { status: 409 });
        return { action: "check-out", record: updated };
      }
      const [record] = await tx.insert(attendance).values({ memberId: target.memberId, source: "qr", recordedBy: actor.id }).returning();
      return { action: "check-in", record };
    });
    await db.insert(notifications).values({ profileId: target.profileId, title: checkin.action === "check-in" ? "You are checked in" : "You are checked out", message: checkin.action === "check-in" ? "Your gym visit has started. Have a strong session." : "Your visit has been recorded. See you soon.", type: "attendance" });
    return Response.json({ ...checkin, member: { name: target.memberName, code: target.memberCode } });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Attendance scan failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not record attendance." }, { status });
  }
}

import { and, desc, eq, gte, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { memberships, members, notifications, profiles, trainerAssignments, trainerBookings, trainers } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const query = db.select({ id: trainerBookings.id, trainerId: trainers.id, trainer: trainers.name, specialization: trainers.specialization, memberId: members.id, member: profiles.fullName, memberCode: members.memberCode, startsAt: trainerBookings.startsAt, durationMinutes: trainerBookings.durationMinutes, status: trainerBookings.status, memberNote: trainerBookings.memberNote, createdAt: trainerBookings.createdAt }).from(trainerBookings).innerJoin(trainers, eq(trainerBookings.trainerId, trainers.id)).innerJoin(members, eq(trainerBookings.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id));
    if (user.role === "admin") return Response.json({ bookings: await query.orderBy(desc(trainerBookings.startsAt)).limit(200) });
    if (user.role === "member" && user.memberId) return Response.json({ bookings: await query.where(eq(trainerBookings.memberId, user.memberId)).orderBy(desc(trainerBookings.startsAt)).limit(100) });
    if (user.role === "trainer" && user.trainerId) return Response.json({ bookings: await query.where(eq(trainerBookings.trainerId, user.trainerId)).orderBy(desc(trainerBookings.startsAt)).limit(100) });
    return Response.json({ bookings: [] });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Bookings are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["member"]);
    if (!user.memberId) return Response.json({ error: "Member profile is not available." }, { status: 409 });
    const body = await request.json();
    const trainerId = String(body.trainerId ?? "");
    const startsAt = new Date(String(body.startsAt ?? ""));
    const durationMinutes = Math.min(120, Math.max(30, Number(body.durationMinutes) || 60));
    const memberNote = String(body.memberNote ?? "").trim().slice(0, 500) || null;
    if (!trainerId || Number.isNaN(startsAt.getTime()) || startsAt <= new Date() || startsAt > new Date(Date.now() + 90 * 86400000)) return Response.json({ error: "Choose an available trainer and a session time within the next 90 days." }, { status: 400 });
    const active = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.memberId, user.memberId), eq(memberships.status, "active"), gte(memberships.expiresAt, new Date().toISOString().slice(0, 10)))).limit(1);
    if (!active.length) return Response.json({ error: "An active membership is required to book a trainer session." }, { status: 403 });
    const [trainer] = await db.select({ id: trainers.id, name: trainers.name }).from(trainers).where(and(eq(trainers.id, trainerId), eq(trainers.active, true))).limit(1);
    if (!trainer) return Response.json({ error: "This trainer is not available." }, { status: 404 });

    const endAt = new Date(startsAt.getTime() + durationMinutes * 60000);
    const conflicts = await db.select({ id: trainerBookings.id }).from(trainerBookings).where(and(eq(trainerBookings.trainerId, trainerId), or(eq(trainerBookings.status, "pending"), eq(trainerBookings.status, "confirmed")), sql`${trainerBookings.startsAt} < ${endAt} and ${trainerBookings.startsAt} + (${trainerBookings.durationMinutes} * interval '1 minute') > ${startsAt}`)).limit(1);
    if (conflicts.length) return Response.json({ error: "That trainer already has a session during this time. Choose another slot." }, { status: 409 });
    const [booking] = await db.insert(trainerBookings).values({ trainerId, memberId: user.memberId, startsAt, durationMinutes, memberNote, status: "pending" }).returning();
    await db.insert(notifications).values({ profileId: user.id, title: "Session request sent", message: `Your ${trainer.name} booking is pending confirmation.`, type: "booking" });
    return Response.json({ booking, message: "Session request sent to the trainer." }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : error && typeof error === "object" && "code" in error && error.code === "23P01" ? 409 : 500;
    if (status === 500) console.error("Booking creation failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : status === 409 ? "That session overlaps another booking." : "Could not request this session." }, { status });
  }
}

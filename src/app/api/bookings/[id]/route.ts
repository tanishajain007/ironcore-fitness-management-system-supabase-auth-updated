import { and, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { members, notifications, profiles, trainerBookings, trainers } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await request.json();
    const status = String(body.status ?? "");
    if (!new Set(["confirmed", "completed", "cancelled", "rejected"]).has(status)) return Response.json({ error: "Choose a valid booking update." }, { status: 400 });
    const [booking] = await db.select().from(trainerBookings).where(eq(trainerBookings.id, id)).limit(1);
    if (!booking) return Response.json({ error: "Booking not found." }, { status: 404 });
    if (user.role === "member") {
      if (booking.memberId !== user.memberId || status !== "cancelled") return Response.json({ error: "Members may only cancel their own sessions." }, { status: 403 });
      if (booking.startsAt.getTime() - Date.now() < 12 * 60 * 60 * 1000) return Response.json({ error: "Sessions can only be cancelled at least 12 hours in advance." }, { status: 409 });
    } else if (user.role === "trainer") {
      if (user.trainerId !== booking.trainerId || !["confirmed", "completed", "cancelled", "rejected"].includes(status)) return Response.json({ error: "You cannot update this booking." }, { status: 403 });
    } else if (user.role !== "admin") {
      return Response.json({ error: "You cannot update this booking." }, { status: 403 });
    }

    if (status === "confirmed") {
      const endAt = new Date(booking.startsAt.getTime() + booking.durationMinutes * 60000);
      const conflicts = await db.select({ id: trainerBookings.id }).from(trainerBookings).where(and(eq(trainerBookings.trainerId, booking.trainerId), sql`${trainerBookings.id} <> ${id}`, or(eq(trainerBookings.status, "pending"), eq(trainerBookings.status, "confirmed")), sql`${trainerBookings.startsAt} < ${endAt} and ${trainerBookings.startsAt} + (${trainerBookings.durationMinutes} * interval '1 minute') > ${booking.startsAt}`)).limit(1);
      if (conflicts.length) return Response.json({ error: "This booking conflicts with another trainer session." }, { status: 409 });
    }
    const [updated] = await db.update(trainerBookings).set({ status, updatedAt: new Date() }).where(eq(trainerBookings.id, id)).returning();
    const [member] = await db.select({ profileId: members.profileId, name: profiles.fullName }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id)).where(eq(members.id, booking.memberId)).limit(1);
    const [trainer] = await db.select({ profileId: trainers.profileId, name: trainers.name }).from(trainers).where(eq(trainers.id, booking.trainerId)).limit(1);
    if (member && (status !== "cancelled" || user.role !== "member")) await db.insert(notifications).values({ profileId: member.profileId, title: `Session ${status}`, message: `Your ${trainer?.name ?? "trainer"} session is now ${status}.`, type: "booking" });
    if (trainer?.profileId && user.role === "member") await db.insert(notifications).values({ profileId: trainer.profileId, title: "New session request", message: `${member?.name ?? "A member"} requested a training session.`, type: "booking" });
    return Response.json({ booking: updated });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Booking update failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update this booking." }, { status });
  }
}

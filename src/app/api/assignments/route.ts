import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { members, profiles, trainerAssignments, trainers } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireUser(["admin"]);
    const rows = await db.select({ id: trainerAssignments.id, trainerId: trainers.id, trainer: trainers.name, memberId: members.id, member: profiles.fullName, memberCode: members.memberCode, assignedAt: trainerAssignments.assignedAt }).from(trainerAssignments).innerJoin(trainers, eq(trainerAssignments.trainerId, trainers.id)).innerJoin(members, eq(trainerAssignments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).orderBy(asc(trainers.name), asc(profiles.fullName));
    return Response.json({ assignments: rows });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Assignments are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireUser(["admin"]);
    const body = await request.json();
    const trainerId = String(body.trainerId ?? "");
    const memberId = String(body.memberId ?? "");
    if (!trainerId || !memberId) return Response.json({ error: "Choose a trainer and a member." }, { status: 400 });
    const [assignment] = await db.insert(trainerAssignments).values({ trainerId, memberId }).returning();
    await db.insert((await import("@/db/schema")).auditLogs).values({ actorId: admin.id, action: "trainer.member_assigned", entityType: "trainer_assignment", entityId: assignment.id, details: { trainerId, memberId } });
    const [member] = await db.select({ profileId: profiles.id, name: profiles.fullName }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id)).where(eq(members.id, memberId)).limit(1);
    const [trainer] = await db.select({ name: trainers.name }).from(trainers).where(eq(trainers.id, trainerId)).limit(1);
    if (member && trainer) await db.insert((await import("@/db/schema")).notifications).values({ profileId: member.profileId, title: "Your coach is ready", message: `${trainer.name} has been assigned as your trainer.`, type: "trainer" });
    return Response.json({ assignment }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : error && typeof error === "object" && "code" in error && error.code === "23505" ? 409 : 500;
    if (status === 500) console.error("Trainer assignment failed", error);
    return Response.json({ error: status === 409 ? "This trainer is already assigned to that member." : status < 500 && error instanceof Error ? error.message : "Could not assign this trainer." }, { status });
  }
}

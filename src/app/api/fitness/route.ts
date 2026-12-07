import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { fitnessAssessments, members, profiles, trainerAssignments } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role === "member" && user.memberId) return Response.json({ assessments: await db.select().from(fitnessAssessments).where(eq(fitnessAssessments.memberId, user.memberId)).orderBy(desc(fitnessAssessments.assessedAt)).limit(100) });
    if (user.role === "admin") {
      const rows = await db.select({ assessment: fitnessAssessments, member: profiles.fullName, memberCode: members.memberCode }).from(fitnessAssessments).innerJoin(members, eq(fitnessAssessments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).orderBy(desc(fitnessAssessments.assessedAt)).limit(200);
      return Response.json({ assessments: rows });
    }
    if (user.role === "trainer" && user.trainerId) {
      const assigned = await db.select({ memberId: trainerAssignments.memberId }).from(trainerAssignments).where(eq(trainerAssignments.trainerId, user.trainerId));
      const ids = assigned.map((row) => row.memberId);
      if (!ids.length) return Response.json({ assessments: [] });
      const rows = await db.select({ assessment: fitnessAssessments, member: profiles.fullName, memberCode: members.memberCode }).from(fitnessAssessments).innerJoin(members, eq(fitnessAssessments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(inArray(fitnessAssessments.memberId, ids)).orderBy(desc(fitnessAssessments.assessedAt)).limit(200);
      return Response.json({ assessments: rows });
    }
    return Response.json({ error: "Fitness records are unavailable." }, { status: 403 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Fitness records are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin", "trainer"]);
    const body = await request.json();
    const memberId = String(body.memberId ?? "");
    const weightKg = Number(body.weightKg);
    const heightCm = Number(body.heightCm);
    if (!memberId || !Number.isFinite(weightKg) || weightKg < 20 || weightKg > 500 || !Number.isFinite(heightCm) || heightCm < 80 || heightCm > 260) return Response.json({ error: "Enter a member, weight (20–500 kg), and height (80–260 cm)." }, { status: 400 });
    if (user.role === "trainer") {
      const assigned = await db.select({ id: trainerAssignments.id }).from(trainerAssignments).where(and(eq(trainerAssignments.trainerId, user.trainerId ?? ""), eq(trainerAssignments.memberId, memberId))).limit(1);
      if (!assigned.length) return Response.json({ error: "You can only assess members assigned to you." }, { status: 403 });
    }
    const bmi = weightKg / ((heightCm / 100) ** 2);
    const numericOrNull = (value: unknown) => value === "" || value === null || value === undefined ? null : Number.isFinite(Number(value)) ? Number(value).toFixed(2) : null;
    const [assessment] = await db.insert(fitnessAssessments).values({ memberId, trainerId: user.trainerId ?? null, weightKg: weightKg.toFixed(2), heightCm: heightCm.toFixed(2), bmi: bmi.toFixed(2), bodyFatPercent: numericOrNull(body.bodyFatPercent), chestCm: numericOrNull(body.chestCm), waistCm: numericOrNull(body.waistCm), hipCm: numericOrNull(body.hipCm), armCm: numericOrNull(body.armCm), goals: String(body.goals ?? "").slice(0, 1000) || null, assessedAt: String(body.assessedAt ?? new Date().toISOString().slice(0, 10)) }).returning();
    const { auditLogs, notifications, members, profiles } = await import("@/db/schema");
    const [member] = await db.select({ profileId: members.profileId }).from(members).where(eq(members.id, memberId)).limit(1);
    if (member) await db.insert(notifications).values({ profileId: member.profileId, title: "Fitness assessment updated", message: `Your latest assessment is available. BMI ${bmi.toFixed(1)} (an estimate, not a medical diagnosis).`, type: "fitness" });
    await db.insert(auditLogs).values({ actorId: user.id, action: "fitness.assessment_created", entityType: "fitness_assessment", entityId: assessment.id, details: { memberId, bmi: Number(bmi.toFixed(2)) } });
    return Response.json({ assessment }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Fitness assessment failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not save this assessment." }, { status });
  }
}

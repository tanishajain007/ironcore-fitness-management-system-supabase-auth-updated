import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberWorkouts, trainerAssignments, workoutExercises, workoutPlans } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const plans = user.role === "member" && user.memberId
      ? await db.select({ assignmentId: memberWorkouts.id, startsOn: memberWorkouts.startsOn, plan: workoutPlans }).from(memberWorkouts).innerJoin(workoutPlans, eq(memberWorkouts.planId, workoutPlans.id)).where(and(eq(memberWorkouts.memberId, user.memberId), eq(memberWorkouts.active, true))).orderBy(desc(memberWorkouts.createdAt)).limit(50)
      : await db.select({ assignmentId: workoutPlans.id, startsOn: workoutPlans.createdAt, plan: workoutPlans }).from(workoutPlans).where(eq(workoutPlans.active, true)).orderBy(desc(workoutPlans.createdAt)).limit(100);
    const allExercises = plans.length ? await db.select().from(workoutExercises).where(eq(workoutExercises.planId, plans[0].plan.id)).orderBy(workoutExercises.sortOrder) : [];
    const exercisePlans = await Promise.all(plans.map(async ({ plan }) => ({ plan, exercises: await db.select().from(workoutExercises).where(eq(workoutExercises.planId, plan.id)).orderBy(workoutExercises.sortOrder) })));
    return Response.json({ workouts: exercisePlans, exercises: allExercises });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Workout plans are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin", "trainer"]);
    const body = await request.json();
    const title = String(body.title ?? "").trim().slice(0, 120);
    const description = String(body.description ?? "").trim().slice(0, 2000);
    const difficulty = String(body.difficulty ?? "intermediate");
    const memberId = String(body.memberId ?? "");
    const exerciseInput = Array.isArray(body.exercises) ? body.exercises.slice(0, 40) : [];
    if (title.length < 2 || !["beginner", "intermediate", "advanced"].includes(difficulty)) return Response.json({ error: "Enter a plan title and valid difficulty." }, { status: 400 });
    if (user.role === "trainer" && memberId) {
      const assigned = await db.select({ id: trainerAssignments.id }).from(trainerAssignments).where(and(eq(trainerAssignments.trainerId, user.trainerId ?? ""), eq(trainerAssignments.memberId, memberId))).limit(1);
      if (!assigned.length) return Response.json({ error: "You can only assign plans to members assigned to you." }, { status: 403 });
    }
    const result = await db.transaction(async (tx) => {
      const [plan] = await tx.insert(workoutPlans).values({ title, description, difficulty, createdBy: user.id }).returning();
      const exercises = exerciseInput.map((item: Record<string, unknown>, index: number) => ({ planId: plan.id, name: String(item.name ?? "Exercise").trim().slice(0, 120), instructions: String(item.instructions ?? "").slice(0, 1000), sets: Math.min(20, Math.max(1, Number(item.sets) || 3)), repetitions: String(item.repetitions ?? "12").slice(0, 40), durationMinutes: Math.max(0, Math.min(240, Number(item.durationMinutes) || 0)), dayLabel: String(item.dayLabel ?? "Day 1").slice(0, 32), sortOrder: index }));
      if (exercises.length) await tx.insert(workoutExercises).values(exercises);
      let assignment = null;
      if (memberId) [assignment] = await tx.insert(memberWorkouts).values({ memberId, planId: plan.id, assignedBy: user.id }).returning();
      return { plan, assignment };
    });
    if (memberId) {
      const { members, notifications } = await import("@/db/schema");
      const [member] = await db.select({ profileId: members.profileId }).from(members).where(eq(members.id, memberId)).limit(1);
      if (member) await db.insert(notifications).values({ profileId: member.profileId, title: "Workout plan updated", message: `Your trainer assigned “${title}”.`, type: "workout" });
    }
    return Response.json(result, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Workout plan creation failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not create the workout plan." }, { status });
  }
}

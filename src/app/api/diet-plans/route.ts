import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dietPlans, memberDietPlans, members, notifications, trainerAssignments } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const rows = user.role === "member" && user.memberId
      ? await db.select({ assignment: memberDietPlans, plan: dietPlans }).from(memberDietPlans).innerJoin(dietPlans, eq(memberDietPlans.planId, dietPlans.id)).where(and(eq(memberDietPlans.memberId, user.memberId), eq(memberDietPlans.active, true))).orderBy(desc(memberDietPlans.createdAt)).limit(50)
      : (await db.select().from(dietPlans).where(eq(dietPlans.active, true)).orderBy(desc(dietPlans.createdAt)).limit(100)).map((plan) => ({ assignment: null, plan }));
    return Response.json({ diets: rows });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Nutrition plans are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin", "trainer"]);
    const body = await request.json();
    const title = String(body.title ?? "").trim().slice(0, 120);
    const description = String(body.description ?? "").trim().slice(0, 1500);
    const memberId = String(body.memberId ?? "");
    const meals = Array.isArray(body.meals) ? body.meals.slice(0, 12).map((item: Record<string, unknown>) => ({ name: String(item.name ?? "Meal").slice(0, 60), time: String(item.time ?? "").slice(0, 30), items: String(item.items ?? "").slice(0, 500), calories: Math.max(0, Math.min(10000, Number(item.calories) || 0)), protein: Math.max(0, Math.min(1000, Number(item.protein) || 0)), carbs: Math.max(0, Math.min(1000, Number(item.carbs) || 0)), fat: Math.max(0, Math.min(1000, Number(item.fat) || 0)) })) : [];
    if (title.length < 2 || meals.length === 0) return Response.json({ error: "Provide a plan title and at least one meal." }, { status: 400 });
    if (user.role === "trainer" && memberId) {
      const assigned = await db.select({ id: trainerAssignments.id }).from(trainerAssignments).where(and(eq(trainerAssignments.trainerId, user.trainerId ?? ""), eq(trainerAssignments.memberId, memberId))).limit(1);
      if (!assigned.length) return Response.json({ error: "You can only assign plans to members assigned to you." }, { status: 403 });
    }
    const result = await db.transaction(async (tx) => {
      const [plan] = await tx.insert(dietPlans).values({ title, description, meals, createdBy: user.id }).returning();
      let assignment = null;
      if (memberId) [assignment] = await tx.insert(memberDietPlans).values({ memberId, planId: plan.id, assignedBy: user.id }).returning();
      return { plan, assignment };
    });
    if (memberId) {
      const [member] = await db.select({ profileId: members.profileId }).from(members).where(eq(members.id, memberId)).limit(1);
      if (member) await db.insert(notifications).values({ profileId: member.profileId, title: "Nutrition plan updated", message: `Your trainer assigned “${title}”.`, type: "diet" });
    }
    return Response.json(result, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Diet plan creation failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not create the nutrition plan." }, { status });
  }
}

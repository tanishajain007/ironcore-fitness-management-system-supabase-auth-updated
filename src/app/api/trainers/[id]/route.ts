import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, trainers } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireUser(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const update: Partial<typeof trainers.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.name === "string") update.name = body.name.trim().slice(0, 120);
    if (typeof body.specialization === "string") update.specialization = body.specialization.trim().slice(0, 160);
    if (typeof body.bio === "string") update.bio = body.bio.slice(0, 1000);
    if (typeof body.availableTimings === "string") update.availableTimings = body.availableTimings.slice(0, 240);
    if (body.sessionPriceInr !== undefined) update.sessionPriceInr = Math.max(0, Number(body.sessionPriceInr) || 0).toFixed(2);
    if (typeof body.active === "boolean") update.active = body.active;
    const [trainer] = await db.update(trainers).set(update).where(eq(trainers.id, id)).returning();
    if (!trainer) return Response.json({ error: "Trainer not found." }, { status: 404 });
    if (trainer.profileId && typeof body.active === "boolean") await db.update(profiles).set({ active: body.active, updatedAt: new Date() }).where(eq(profiles.id, trainer.profileId));
    return Response.json({ trainer });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update this trainer." }, { status });
  }
}

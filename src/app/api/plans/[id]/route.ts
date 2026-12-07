import { eq } from "drizzle-orm";
import { db } from "@/db";
import { membershipPlans, memberships } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireUser(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const update: Partial<typeof membershipPlans.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.name === "string") update.name = body.name.trim().slice(0, 80);
    if (typeof body.description === "string") update.description = body.description.trim().slice(0, 1200);
    if (body.priceInr !== undefined) {
      const price = Number(body.priceInr);
      if (!Number.isFinite(price) || price < 0 || price > 10000000) return Response.json({ error: "Price must be a valid non-negative INR amount." }, { status: 400 });
      update.priceInr = price.toFixed(2);
    }
    if (body.durationDays !== undefined) {
      const duration = Number(body.durationDays);
      if (!Number.isInteger(duration) || duration < 1 || duration > 3650) return Response.json({ error: "Duration must be between 1 and 3650 days." }, { status: 400 });
      update.durationDays = duration;
    }
    if (Array.isArray(body.features)) update.features = body.features.map((item: unknown) => String(item).trim().slice(0, 160)).filter(Boolean).slice(0, 20);
    if (typeof body.popular === "boolean") update.popular = body.popular;
    if (typeof body.active === "boolean") update.active = body.active;
    const [plan] = await db.update(membershipPlans).set(update).where(eq(membershipPlans.id, id)).returning();
    if (!plan) return Response.json({ error: "Membership plan not found." }, { status: 404 });
    return Response.json({ plan });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : error && typeof error === "object" && "code" in error && error.code === "23505" ? 409 : 500;
    if (status === 500) console.error("Plan update failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update the membership plan." }, { status });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireUser(["admin"]);
    const { id } = await context.params;
    const linked = await db.select({ id: memberships.id }).from(memberships).where(eq(memberships.planId, id)).limit(1);
    if (linked.length) return Response.json({ error: "This plan has membership history. Deactivate it to preserve financial and membership records." }, { status: 409 });
    const [deleted] = await db.delete(membershipPlans).where(eq(membershipPlans.id, id)).returning({ id: membershipPlans.id });
    if (!deleted) return Response.json({ error: "Membership plan not found." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not delete the plan." }, { status });
  }
}

import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { membershipPlans } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const showAll = new URL(request.url).searchParams.get("all") === "1";
    if (showAll) await requireUser(["admin"]);
    const plans = showAll ? await db.select().from(membershipPlans).orderBy(asc(membershipPlans.priceInr)) : await db.select().from(membershipPlans).where(eq(membershipPlans.active, true)).orderBy(asc(membershipPlans.priceInr));
    return Response.json({ plans });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Membership plans are unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin"]);
    const body = await request.json();
    const name = String(body.name ?? "").trim().slice(0, 80);
    const description = String(body.description ?? "").trim().slice(0, 1200);
    const price = Number(body.priceInr);
    const durationDays = Number(body.durationDays);
    const features = Array.isArray(body.features) ? body.features.map((item: unknown) => String(item).trim().slice(0, 160)).filter(Boolean).slice(0, 20) : [];
    const trainerSessions = Math.max(0, Math.min(100, Number(body.trainerSessions) || 0));
    if (name.length < 2 || !description || !Number.isFinite(price) || price < 0 || price > 10000000 || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) return Response.json({ error: "Enter a name, description, valid INR price, and duration between 1 and 3650 days." }, { status: 400 });
    const [plan] = await db.insert(membershipPlans).values({ name, description, priceInr: price.toFixed(2), durationDays, features, trainerSessions, popular: Boolean(body.popular), active: body.active !== false }).returning();
    const { auditLogs } = await import("@/db/schema");
    await db.insert(auditLogs).values({ actorId: user.id, action: "plan.created", entityType: "membership_plan", entityId: plan.id, details: { name, priceInr: price } });
    return Response.json({ plan }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : error && typeof error === "object" && "code" in error && error.code === "23505" ? 409 : 500;
    const message = status < 500 && error instanceof Error ? error.message : status === 409 ? "A plan with this name already exists." : "Could not save the membership plan.";
    if (status === 500) console.error("Plan creation failed", error);
    return Response.json({ error: message }, { status });
  }
}

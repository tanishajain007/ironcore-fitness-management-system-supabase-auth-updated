import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { equipment } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser(["admin"]);
    return Response.json({ equipment: await db.select().from(equipment).orderBy(asc(equipment.name)).limit(500) });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Inventory is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin"]);
    const body = await request.json();
    const name = String(body.name ?? "").trim().slice(0, 120);
    const category = String(body.category ?? "").trim().slice(0, 80);
    const quantity = Number(body.quantity ?? 1);
    const status = String(body.status ?? "available");
    if (name.length < 2 || !category || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000 || !["available", "maintenance", "damaged"].includes(status)) return Response.json({ error: "Enter a valid name, category, quantity, and equipment status." }, { status: 400 });
    const [item] = await db.insert(equipment).values({ equipmentCode: `EQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`, name, category, quantity, condition: String(body.condition ?? "excellent").slice(0, 30), status, purchaseDate: body.purchaseDate || null, purchaseCostInr: Math.max(0, Number(body.purchaseCostInr) || 0).toFixed(2), nextMaintenanceAt: body.nextMaintenanceAt || null }).returning();
    const { auditLogs } = await import("@/db/schema");
    await db.insert(auditLogs).values({ actorId: user.id, action: "equipment.created", entityType: "equipment", entityId: item.id, details: { name, category, quantity } });
    return Response.json({ equipment: item }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Equipment creation failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not add equipment." }, { status });
  }
}

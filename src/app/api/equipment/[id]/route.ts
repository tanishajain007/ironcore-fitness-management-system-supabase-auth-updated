import { eq } from "drizzle-orm";
import { db } from "@/db";
import { equipment, equipmentMaintenance } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const update: Partial<typeof equipment.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.name === "string") update.name = body.name.trim().slice(0, 120);
    if (typeof body.category === "string") update.category = body.category.trim().slice(0, 80);
    if (body.quantity !== undefined) {
      const quantity = Number(body.quantity);
      if (!Number.isInteger(quantity) || quantity < 0) return Response.json({ error: "Quantity must be a non-negative whole number." }, { status: 400 });
      update.quantity = quantity;
    }
    if (typeof body.status === "string" && ["available", "maintenance", "damaged"].includes(body.status)) update.status = body.status;
    if (typeof body.condition === "string") update.condition = body.condition.slice(0, 30);
    if (body.nextMaintenanceAt !== undefined) update.nextMaintenanceAt = body.nextMaintenanceAt || null;
    const [item] = await db.update(equipment).set(update).where(eq(equipment.id, id)).returning();
    if (!item) return Response.json({ error: "Equipment not found." }, { status: 404 });
    if (body.maintenanceDescription) await db.insert(equipmentMaintenance).values({ equipmentId: id, maintenanceDate: new Date().toISOString().slice(0, 10), description: String(body.maintenanceDescription).slice(0, 1000), costInr: Math.max(0, Number(body.maintenanceCost) || 0).toFixed(2) });
    await db.insert((await import("@/db/schema")).auditLogs).values({ actorId: user.id, action: "equipment.updated", entityType: "equipment", entityId: id, details: { status: update.status, condition: update.condition } });
    return Response.json({ equipment: item });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Equipment update failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update equipment." }, { status });
  }
}

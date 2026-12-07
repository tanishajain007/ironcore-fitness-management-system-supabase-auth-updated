import { eq } from "drizzle-orm";
import { db } from "@/db";
import { trainerAssignments } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const admin = await requireUser(["admin"]);
    const { id } = await context.params;
    const [assignment] = await db.delete(trainerAssignments).where(eq(trainerAssignments.id, id)).returning();
    if (!assignment) return Response.json({ error: "Assignment not found." }, { status: 404 });
    await db.insert((await import("@/db/schema")).auditLogs).values({ actorId: admin.id, action: "trainer.member_unassigned", entityType: "trainer_assignment", entityId: id, details: { trainerId: assignment.trainerId, memberId: assignment.memberId } });
    return Response.json({ ok: true });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not remove this assignment." }, { status });
  }
}

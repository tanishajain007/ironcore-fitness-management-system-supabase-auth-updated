import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const rows = await db.select().from(notifications).where(eq(notifications.profileId, user.id)).orderBy(desc(notifications.createdAt)).limit(100);
    return Response.json({ notifications: rows, unread: rows.filter((row) => !row.readAt).length });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Notifications are unavailable." }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const id = String(body.id ?? "");
    if (body.all === true) {
      await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.profileId, user.id), isNull(notifications.readAt)));
      return Response.json({ ok: true });
    }
    if (!id) return Response.json({ error: "Notification id is required." }, { status: 400 });
    const [updated] = await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.profileId, user.id))).returning({ id: notifications.id });
    if (!updated) return Response.json({ error: "Notification not found." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not update notifications." }, { status });
  }
}

import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select({ id: announcements.id, title: announcements.title, body: announcements.body, createdAt: announcements.createdAt }).from(announcements).where(eq(announcements.published, true)).orderBy(desc(announcements.createdAt)).limit(20);
    return Response.json({ announcements: rows });
  } catch (error) {
    console.error("Announcement list failed", error);
    return Response.json({ announcements: [] });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin"]);
    const body = await request.json();
    const title = String(body.title ?? "").trim().slice(0, 160);
    const message = String(body.body ?? "").trim().slice(0, 3000);
    if (title.length < 3 || message.length < 10) return Response.json({ error: "Enter an announcement title and a message of at least 10 characters." }, { status: 400 });
    const [created] = await db.insert(announcements).values({ title, body: message, published: body.published !== false, createdBy: user.id }).returning();
    const { members, notifications, profiles } = await import("@/db/schema");
    const recipients = await db.select({ profileId: members.profileId }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id)).where(eq(profiles.active, true));
    if (created.published && recipients.length) await db.insert(notifications).values(recipients.map(({ profileId }) => ({ profileId, title: `Gym update: ${title}`, message, type: "announcement" })));
    return Response.json({ announcement: created, notifiedMembers: created.published ? recipients.length : 0 }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Announcement create failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not publish this announcement." }, { status });
  }
}

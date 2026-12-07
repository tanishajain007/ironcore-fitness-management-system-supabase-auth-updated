import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { members, notifications, progressRecords } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role === "member" && user.memberId) return Response.json({ progress: await db.select().from(progressRecords).where(eq(progressRecords.memberId, user.memberId)).orderBy(desc(progressRecords.recordedAt)).limit(100) });
    if (user.role === "admin") return Response.json({ progress: await db.select().from(progressRecords).orderBy(desc(progressRecords.recordedAt)).limit(200) });
    return Response.json({ error: "Progress records are only available to members and admins." }, { status: 403 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Progress is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["member"]);
    if (!user.memberId) return Response.json({ error: "Member profile is not available." }, { status: 409 });
    const body = await request.json();
    const weight = body.weightKg === "" || body.weightKg === undefined ? null : Number(body.weightKg);
    if (weight !== null && (!Number.isFinite(weight) || weight < 20 || weight > 500)) return Response.json({ error: "Weight must be between 20 and 500 kg." }, { status: 400 });
    const photoUrl = String(body.photoUrl ?? "").trim().slice(0, 1200) || null;
    const consentToPhoto = Boolean(body.consentToPhoto);
    if (photoUrl && !consentToPhoto) return Response.json({ error: "Explicit consent is required before saving progress photos." }, { status: 400 });
    const [record] = await db.insert(progressRecords).values({ memberId: user.memberId, weightKg: weight === null ? null : weight.toFixed(2), note: String(body.note ?? "").trim().slice(0, 1000) || null, photoUrl, consentToPhoto, recordedAt: String(body.recordedAt ?? new Date().toISOString().slice(0, 10)) }).returning();
    await db.insert(notifications).values({ profileId: user.id, title: "Progress saved", message: "Your fitness progress entry has been added to your history.", type: "fitness" });
    return Response.json({ progress: record }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not save your progress." }, { status });
  }
}

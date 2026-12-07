import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, trainers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const showAll = new URL(request.url).searchParams.get("all") === "1";
    if (showAll) await requireUser(["admin"]);
    const query = db.select({ id: trainers.id, name: trainers.name, specialization: trainers.specialization, experienceYears: trainers.experienceYears, certifications: trainers.certifications, availableTimings: trainers.availableTimings, sessionPriceInr: trainers.sessionPriceInr, bio: trainers.bio, photoUrl: trainers.photoUrl, active: trainers.active }).from(trainers);
    const rows = showAll ? await query.orderBy(asc(trainers.name)) : await query.where(eq(trainers.active, true)).orderBy(asc(trainers.name));
    return Response.json({ trainers: rows });
  } catch (error) {
    console.error("Trainer list failed", error);
    return Response.json({ error: "Trainer profiles are temporarily unavailable." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["admin"]);
    const body = await request.json();
    const name = String(body.name ?? "").trim().slice(0, 120);
    const specialization = String(body.specialization ?? "").trim().slice(0, 160);
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim().slice(0, 32) || null;
    const experienceYears = Number(body.experienceYears ?? 0);
    const sessionPriceInr = Number(body.sessionPriceInr ?? 0);
    if (name.length < 2 || specialization.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 60 || !Number.isFinite(sessionPriceInr) || sessionPriceInr < 0) return Response.json({ error: "Enter a valid name, email, specialization, experience, and session price." }, { status: 400 });
    const values = { name, specialization, experienceYears, sessionPriceInr: sessionPriceInr.toFixed(2), certifications: Array.isArray(body.certifications) ? body.certifications.map((value: unknown) => String(value).slice(0, 120)).slice(0, 12) : [], availableTimings: String(body.availableTimings ?? "Weekdays · 6 AM – 9 PM").slice(0, 240), bio: String(body.bio ?? "").slice(0, 1000) || null, photoUrl: String(body.photoUrl ?? "").slice(0, 1200) || null, active: true };
    const temporaryPassword = `${crypto.randomUUID()}aA1!`;
    const adminClient = createSupabaseAdminClient();
    const { data: authCreated, error: authError } = await adminClient.auth.admin.createUser({ email, password: temporaryPassword, email_confirm: true, user_metadata: { full_name: name } });
    if (authError || !authCreated.user) return Response.json({ error: authError?.message ?? "Could not create trainer login." }, { status: 400 });
    await db.update(profiles).set({ fullName: name, phone }).where(eq(profiles.id, authCreated.user.id));
    const { error: roleError } = await adminClient.rpc("ironcore_service_update_profile", { p_user_id: authCreated.user.id, p_role: "trainer", p_active: null });
    if (roleError) throw roleError;
    const [trainer] = await db.insert(trainers).values({ ...values, profileId: authCreated.user.id }).returning();
    const { auditLogs } = await import("@/db/schema");
    await db.insert(auditLogs).values({ actorId: user.id, action: "trainer.created", entityType: "trainer", entityId: trainer.id, details: { name, specialization, email } });
    return Response.json({ trainer, temporaryPassword, warning: "Share this one-time password through a trusted channel. It is not shown again." }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Trainer creation failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not add the trainer." }, { status });
  }
}

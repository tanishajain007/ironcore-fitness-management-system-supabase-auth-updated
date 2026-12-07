import { and, asc, count, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, members, profiles, trainerAssignments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MemberListRow = { id: string; profileId: string; memberCode: string; name: string; email: string; phone: string | null; photoUrl: string | null; active: boolean; registrationDate: string; dateOfBirth: string | null; gender: string | null; address: string | null; emergencyName: string | null; emergencyPhone: string | null };

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== "admin" && user.role !== "trainer") return Response.json({ error: "Members are not available to this account." }, { status: 403 });
    const params = new URL(request.url).searchParams;
    const q = params.get("q")?.trim().slice(0, 80) ?? "";
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(50, Math.max(1, Number(params.get("limit")) || 20));
    const selection = { id: members.id, profileId: profiles.id, memberCode: members.memberCode, name: profiles.fullName, email: profiles.email, phone: profiles.phone, photoUrl: profiles.photoUrl, active: profiles.active, registrationDate: members.registrationDate, dateOfBirth: members.dateOfBirth, gender: members.gender, address: members.address, emergencyName: members.emergencyName, emergencyPhone: members.emergencyPhone };
    const filter = q ? ilike(profiles.fullName, `%${q}%`) : undefined;
    let rows: MemberListRow[];
    let total: { value: number }[];
    if (user.role === "admin") {
      const base = db.select(selection).from(members).innerJoin(profiles, eq(members.profileId, profiles.id));
      rows = filter ? await base.where(filter).orderBy(desc(members.createdAt)).limit(limit).offset((page - 1) * limit) : await base.orderBy(desc(members.createdAt)).limit(limit).offset((page - 1) * limit);
      const countQuery = db.select({ value: count() }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id));
      total = filter ? await countQuery.where(filter) : await countQuery;
    } else {
      const trainerId = user.trainerId ?? "";
      const condition = filter ? and(eq(trainerAssignments.trainerId, trainerId), filter) : eq(trainerAssignments.trainerId, trainerId);
      const assigned = db.select(selection).from(trainerAssignments).innerJoin(members, eq(trainerAssignments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id));
      rows = await assigned.where(condition).orderBy(asc(profiles.fullName)).limit(limit).offset((page - 1) * limit);
      total = await db.select({ value: count() }).from(trainerAssignments).innerJoin(members, eq(trainerAssignments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(condition);
    }
    return Response.json({ members: rows, page, limit, total: Number(total[0]?.value ?? 0), pages: Math.ceil(Number(total[0]?.value ?? 0) / limit) });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Member directory is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireUser(["admin"]);
    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim().slice(0, 32) || null;
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Enter a valid member name and email address." }, { status: 400 });
    const temporaryPassword = `${crypto.randomUUID()}aA1!`;
    const adminClient = createSupabaseAdminClient();
    const { data: authCreated, error: authError } = await adminClient.auth.admin.createUser({ email, password: temporaryPassword, email_confirm: true, user_metadata: { full_name: fullName } });
    if (authError || !authCreated.user) return Response.json({ error: authError?.message ?? "Could not create member login." }, { status: 400 });
    const [profile] = await db.update(profiles).set({ fullName, phone }).where(eq(profiles.id, authCreated.user.id)).returning({ id: profiles.id, fullName: profiles.fullName, email: profiles.email, phone: profiles.phone });
    const [record] = await db.update(members).set({ dateOfBirth: body.dateOfBirth || null, gender: String(body.gender ?? "").slice(0, 32) || null, address: String(body.address ?? "").slice(0, 500) || null, emergencyName: String(body.emergencyName ?? "").slice(0, 120) || null, emergencyPhone: String(body.emergencyPhone ?? "").slice(0, 32) || null }).where(eq(members.profileId, authCreated.user.id)).returning({ id: members.id, memberCode: members.memberCode, registrationDate: members.registrationDate });
    if (!profile || !record) return Response.json({ error: "The Auth account was created but its member profile could not be loaded. Check the auth profile trigger." }, { status: 500 });
    const member = { ...profile, ...record };
    await db.insert((await import("@/db/schema")).auditLogs).values({ actorId: admin.id, action: "member.created", entityType: "member", entityId: member.id, details: { email } });
    return Response.json({ member, temporaryPassword, warning: "Share this one-time password through a trusted channel. It is not shown again." }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : error && typeof error === "object" && "code" in error && error.code === "23505" ? 409 : 500;
    if (status === 500) console.error("Member creation failed", error);
    return Response.json({ error: status === 409 ? "A profile with this email already exists." : status < 500 && error instanceof Error ? error.message : "Could not create this member." }, { status });
  }
}

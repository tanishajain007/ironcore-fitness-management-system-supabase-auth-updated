import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { safeEqual } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const bootstrapSecret = process.env.ADMIN_BOOTSTRAP_TOKEN;
  if (!bootstrapSecret) return Response.json({ error: "Administrator bootstrap is not configured. Set ADMIN_BOOTSTRAP_TOKEN on the server first." }, { status: 503 });
  if (!safeEqual(request.headers.get("x-bootstrap-token") ?? "", bootstrapSecret)) return Response.json({ error: "Invalid bootstrap token." }, { status: 403 });
  try {
    const admins = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.role, "admin")).limit(1);
    if (admins.length) return Response.json({ error: "An administrator already exists. Bootstrap is permanently closed." }, { status: 409 });
    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Enter a valid name and email." }, { status: 400 });
    if (password.length < 12 || password.length > 128) return Response.json({ error: "Admin password must be at least 12 characters." }, { status: 400 });
    const adminClient = createSupabaseAdminClient();
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (createError || !created.user) return Response.json({ error: createError?.message ?? "Could not create administrator." }, { status: 400 });
    await db.update(profiles).set({ fullName }).where(eq(profiles.id, created.user.id));
    const { error: roleError } = await adminClient.rpc("ironcore_service_update_profile", { p_user_id: created.user.id, p_role: "admin", p_active: null });
    if (roleError) throw roleError;
    const supabase = await createSupabaseServerClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return Response.json({ error: "Admin was created. Please sign in from the admin portal." }, { status: 201 });
    return Response.json({ user: { id: created.user.id, fullName, email, role: "admin" } }, { status: 201 });
  } catch (error) {
    console.error("Admin bootstrap failed", error);
    return Response.json({ error: "Administrator bootstrap failed. Check the Supabase service-role configuration." }, { status: 500 });
  }
}

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const requestedRole = body.role ? String(body.role) : "";
    if (!email || !password) return Response.json({ error: "Enter your email and password." }, { status: 400 });
    if (requestedRole && !["admin", "member", "trainer"].includes(requestedRole)) return Response.json({ error: "Invalid login portal." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    const rows = await db.select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email, role: profiles.role, phone: profiles.phone, photoUrl: profiles.photoUrl, active: profiles.active })
      .from(profiles).where(eq(profiles.id, data.user.id)).limit(1);
    const profile = rows[0];
    if (!profile || !profile.active) { await supabase.auth.signOut(); return Response.json({ error: "This account is inactive. Contact the gym administrator." }, { status: 403 }); }
    if (requestedRole && profile.role !== requestedRole) { await supabase.auth.signOut(); return Response.json({ error: `This account is not registered as a ${requestedRole}. Please use the correct login portal.` }, { status: 403 }); }
    return Response.json({ user: { id: profile.id, fullName: profile.fullName, email: profile.email, role: profile.role, phone: profile.phone, photoUrl: profile.photoUrl } });
  } catch (error) {
    console.error("Login failed", error);
    return Response.json({ error: "Sign in is temporarily unavailable. Check the Supabase environment settings and try again." }, { status: 500 });
  }
}

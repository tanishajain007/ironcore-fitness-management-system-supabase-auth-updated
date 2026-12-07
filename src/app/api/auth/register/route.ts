import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const phone = String(body.phone ?? "").trim().slice(0, 32) || null;
    if (fullName.length < 2) return Response.json({ error: "Please enter your full name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    if (password.length < 8 || password.length > 128) return Response.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) return Response.json({ error: error.message }, { status: error.status === 429 ? 429 : 400 });
    if (!data.user) return Response.json({ error: "Supabase did not return an account. Please try again." }, { status: 400 });
    // The database trigger creates the member profile. Update only the optional phone field here.
    await db.update(profiles).set({ phone }).where(eq(profiles.id, data.user.id));
    if (!data.session) return Response.json({ confirmationRequired: true, message: "Account created. Check your email to confirm your address, then sign in." }, { status: 201 });
    return Response.json({ user: { id: data.user.id, fullName, email, role: "member" } }, { status: 201 });
  } catch (error) {
    console.error("Member registration failed", error);
    return Response.json({ error: "We could not create your account. Verify the Supabase settings and try again." }, { status: 500 });
  }
}

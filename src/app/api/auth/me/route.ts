import { getCurrentProfile } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentProfile();
    if (!user) return Response.json({ user: null }, { status: 401 });
    return Response.json({ user });
  } catch (error) {
    console.error("Session lookup failed", error);
    return Response.json({ error: "Unable to verify your session." }, { status: 500 });
  }
}

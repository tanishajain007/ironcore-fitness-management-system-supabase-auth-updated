import { clearSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  try {
    await clearSession();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Logout failed", error);
    return Response.json({ error: "Unable to close your session." }, { status: 500 });
  }
}

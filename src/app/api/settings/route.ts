import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { gymSettings } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const PUBLIC_SETTINGS = ["gym_name", "gym_address", "gym_phone", "gym_email", "upi_id", "upi_name", "upi_qr_url", "opening_hours"];

export async function GET() {
  try {
    const user = await (async () => { try { return await requireUser(); } catch { return null; } })();
    const rows = user?.role === "admin" ? await db.select().from(gymSettings).orderBy(asc(gymSettings.key)) : await db.select({ key: gymSettings.key, value: gymSettings.value, isPublic: gymSettings.isPublic, updatedAt: gymSettings.updatedAt }).from(gymSettings).where(eq(gymSettings.isPublic, true)).orderBy(asc(gymSettings.key));
    return Response.json({ settings: Object.fromEntries(rows.map((row) => [row.key, row.value])), configured: user?.role === "admin" || rows.length > 0, allowedPublicKeys: PUBLIC_SETTINGS });
  } catch (error) {
    console.error("Settings query failed", error);
    return Response.json({ settings: {}, configured: false, error: "Gym settings are not available yet." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser(["admin"]);
    const body = await request.json();
    const incoming = body.settings && typeof body.settings === "object" ? body.settings as Record<string, unknown> : {};
    const allowed = new Set([...PUBLIC_SETTINGS, "payment_instructions"]);
    const entries = Object.entries(incoming).filter(([key]) => allowed.has(key));
    if (!entries.length) return Response.json({ error: "No supported setting values were provided." }, { status: 400 });
    for (const [key, rawValue] of entries) {
      const value = String(rawValue ?? "").trim().slice(0, 600);
      if (key === "upi_id" && value && !/^[\w.\-]{2,100}@[\w]{2,40}$/.test(value)) return Response.json({ error: "UPI ID must use the format name@bank." }, { status: 400 });
      await db.insert(gymSettings).values({ key, value, isPublic: PUBLIC_SETTINGS.includes(key), updatedBy: user.id, updatedAt: new Date() }).onConflictDoUpdate({ target: gymSettings.key, set: { value, isPublic: PUBLIC_SETTINGS.includes(key), updatedBy: user.id, updatedAt: new Date() } });
    }
    return Response.json({ ok: true });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not save gym settings." }, { status });
  }
}

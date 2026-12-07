import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireUser(["admin"]);
    return Response.json({ messages: await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(200) });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Contact inbox is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim().slice(0, 32) || null;
    const message = String(body.message ?? "").trim().slice(0, 3000);
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) return Response.json({ error: "Please provide your name, a valid email, and a message of at least 10 characters." }, { status: 400 });
    const [created] = await db.insert(contactMessages).values({ name, email, phone, message }).returning({ id: contactMessages.id, createdAt: contactMessages.createdAt });
    return Response.json({ message: "Thanks — our team will be in touch soon.", enquiryId: created.id }, { status: 201 });
  } catch (error) {
    console.error("Contact submission failed", error);
    return Response.json({ error: "Could not send your message. Please try again later." }, { status: 500 });
  }
}

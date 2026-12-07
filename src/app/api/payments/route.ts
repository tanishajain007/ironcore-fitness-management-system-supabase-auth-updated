import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { membershipPlans, memberships, members, paymentVerifications, payments, profiles } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role === "trainer") return Response.json({ error: "Payments are not available to trainer accounts." }, { status: 403 });
    const query = db.select({ id: payments.id, amountInr: payments.amountInr, method: payments.method, status: payments.status, utr: payments.utr, proofUrl: payments.proofUrl, receiptNumber: payments.receiptNumber, verificationNote: payments.verificationNote, reviewedAt: payments.reviewedAt, createdAt: payments.createdAt, memberId: payments.memberId, memberCode: members.memberCode, memberName: profiles.fullName, email: profiles.email, planId: payments.planId, planName: membershipPlans.name, membershipId: payments.membershipId }).from(payments).innerJoin(members, eq(payments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).innerJoin(membershipPlans, eq(payments.planId, membershipPlans.id));
    const rows = user.role === "admin" ? await query.orderBy(desc(payments.createdAt)).limit(200) : await query.where(eq(payments.memberId, user.memberId ?? "")).orderBy(desc(payments.createdAt)).limit(100);
    return Response.json({ payments: rows });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Payment history is unavailable." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(["member"]);
    if (!user.memberId) return Response.json({ error: "Member profile is not available." }, { status: 409 });
    const body = await request.json();
    const planId = String(body.planId ?? "");
    const method = String(body.method ?? "");
    const utr = String(body.utr ?? "").trim().slice(0, 80) || null;
    if (!["upi", "cash"].includes(method)) return Response.json({ error: "Choose UPI or cash payment." }, { status: 400 });
    if (method === "upi" && utr && !/^[A-Za-z0-9\-]{6,80}$/.test(utr)) return Response.json({ error: "Enter a valid UTR / transaction reference." }, { status: 400 });

    const [plan] = await db.select().from(membershipPlans).where(and(eq(membershipPlans.id, planId), eq(membershipPlans.active, true))).limit(1);
    if (!plan) return Response.json({ error: "That membership plan is not available." }, { status: 404 });
    const pending = await db.select({ id: payments.id }).from(payments).where(and(eq(payments.memberId, user.memberId), eq(payments.planId, planId), eq(payments.status, "pending"))).limit(1);
    if (pending.length) return Response.json({ error: "You already have a payment request waiting for review." }, { status: 409 });

    const created = await db.transaction(async (tx) => {
      const [membership] = await tx.insert(memberships).values({ memberId: user.memberId!, planId, status: "pending" }).returning({ id: memberships.id });
      const [payment] = await tx.insert(payments).values({ memberId: user.memberId!, planId, membershipId: membership.id, amountInr: plan.priceInr, method, status: "pending", utr }).returning();
      await tx.insert(paymentVerifications).values({ paymentId: payment.id, submittedUtr: utr, verificationStatus: "pending" });
      return { payment, membershipId: membership.id };
    });
    const { notifications } = await import("@/db/schema");
    await db.insert(notifications).values({ profileId: user.id, title: "Payment request received", message: `${plan.name} · ₹${plan.priceInr}. Your membership will activate after the gym team verifies payment.`, type: "payment" });
    return Response.json({ ...created, message: "Payment request submitted. Membership activates after admin verification." }, { status: 201 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Payment request failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not submit the payment request." }, { status });
  }
}

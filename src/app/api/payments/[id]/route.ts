import { and, desc, eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { auditLogs, membershipPlans, memberships, members, notifications, paymentVerifications, payments, profiles } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const admin = await requireUser(["admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const decision = String(body.status ?? "");
    const note = String(body.verificationNote ?? "").trim().slice(0, 1000) || null;
    if (!new Set(["paid", "rejected"]).has(decision)) return Response.json({ error: "Payment can only be approved or rejected." }, { status: 400 });

    const result = await db.transaction(async (tx) => {
      const [payment] = await tx.select().from(payments).where(eq(payments.id, id)).limit(1);
      if (!payment) throw Object.assign(new Error("Payment request not found."), { status: 404 });
      if (payment.status !== "pending") throw Object.assign(new Error("This payment has already been reviewed."), { status: 409 });
      const [member] = await tx.select({ id: members.id, profileId: members.profileId }).from(members).where(eq(members.id, payment.memberId)).limit(1);
      const [plan] = await tx.select().from(membershipPlans).where(eq(membershipPlans.id, payment.planId)).limit(1);
      if (!member || !plan || !payment.membershipId) throw Object.assign(new Error("Payment is missing its membership record."), { status: 409 });
      const receiptNumber = decision === "paid" ? `IC-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}` : null;
      const now = new Date();
      const [updated] = await tx.update(payments).set({ status: decision, verificationNote: note, reviewedBy: admin.id, reviewedAt: now, receiptNumber, updatedAt: now }).where(and(eq(payments.id, id), eq(payments.status, "pending"))).returning();
      if (!updated) throw Object.assign(new Error("This payment has already been reviewed."), { status: 409 });

      if (decision === "paid") {
        const today = now.toISOString().slice(0, 10);
        const [current] = await tx.select({ expiresAt: memberships.expiresAt }).from(memberships).where(and(eq(memberships.memberId, payment.memberId), eq(memberships.status, "active"))).orderBy(desc(memberships.expiresAt)).limit(1);
        const startsAt = current?.expiresAt && current.expiresAt >= today ? addDays(current.expiresAt, 1) : today;
        const expiresAt = addDays(startsAt, plan.durationDays - 1);
        await tx.update(memberships).set({ status: "active", startsAt, expiresAt, updatedAt: now }).where(eq(memberships.id, payment.membershipId));
      } else {
        await tx.update(memberships).set({ status: "cancelled", updatedAt: now }).where(eq(memberships.id, payment.membershipId));
      }

      await tx.insert(paymentVerifications).values({ paymentId: id, submittedUtr: payment.utr, screenshotUrl: payment.proofUrl, verificationStatus: decision === "paid" ? "approved" : "rejected", note, reviewedBy: admin.id, reviewedAt: now }).onConflictDoUpdate({ target: paymentVerifications.paymentId, set: { verificationStatus: decision === "paid" ? "approved" : "rejected", note, reviewedBy: admin.id, reviewedAt: now } });
      await tx.insert(notifications).values({ profileId: member.profileId, title: decision === "paid" ? "Payment verified" : "Payment needs attention", message: decision === "paid" ? `Your payment of ₹${payment.amountInr} was verified. Receipt ${receiptNumber} is ready.` : `Your payment request was not approved.${note ? ` ${note}` : " Please contact the front desk."}`, type: "payment" });
      await tx.insert(auditLogs).values({ actorId: admin.id, action: `payment.${decision}`, entityType: "payment", entityId: id, details: { note, receiptNumber } });
      return { payment: updated, receiptNumber };
    });
    return Response.json({ ...result, message: decision === "paid" ? "Payment approved and membership activated." : "Payment request rejected." });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Payment review failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Could not review this payment." }, { status });
  }
}

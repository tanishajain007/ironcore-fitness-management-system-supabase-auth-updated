import { and, count, eq, gte, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { attendance, membershipPlans, memberships, members, payments, trainerBookings } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const num = (value: string | number | null | undefined) => Number(value ?? 0);

export async function GET(request: Request) {
  try {
    await requireUser(["admin"]);
    const url = new URL(request.url);
    const from = url.searchParams.get("from") ?? `${new Date().getUTCFullYear()}-01-01`;
    const to = url.searchParams.get("to") ?? new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return Response.json({ error: "Dates must use YYYY-MM-DD." }, { status: 400 });
    const [revenueByMonth, attendanceByDay, planPopularity, paymentTotals, memberCount, attendanceCount, bookingsCount] = await Promise.all([
      db.select({ period: sql<string>`to_char(date_trunc('month', ${payments.createdAt}), 'YYYY-MM')`, revenue: sum(payments.amountInr), transactions: count() }).from(payments).where(and(eq(payments.status, "paid"), gte(payments.createdAt, new Date(`${from}T00:00:00Z`)), sql`${payments.createdAt} < ${new Date(`${to}T23:59:59.999Z`)}`)).groupBy(sql`date_trunc('month', ${payments.createdAt})`).orderBy(sql`date_trunc('month', ${payments.createdAt})`).limit(12),
      db.select({ period: sql<string>`to_char(date_trunc('day', ${attendance.checkIn}), 'YYYY-MM-DD')`, visits: count() }).from(attendance).where(and(gte(attendance.checkIn, new Date(`${from}T00:00:00Z`)), sql`${attendance.checkIn} < ${new Date(`${to}T23:59:59.999Z`)}`)).groupBy(sql`date_trunc('day', ${attendance.checkIn})`).orderBy(sql`date_trunc('day', ${attendance.checkIn})`).limit(90),
      db.select({ plan: membershipPlans.name, memberships: count() }).from(memberships).innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id)).groupBy(membershipPlans.name).orderBy(sql`count(*) desc`).limit(8),
      db.select({ status: payments.status, method: payments.method, amount: sum(payments.amountInr), transactions: count() }).from(payments).where(and(gte(payments.createdAt, new Date(`${from}T00:00:00Z`)), sql`${payments.createdAt} < ${new Date(`${to}T23:59:59.999Z`)}`)).groupBy(payments.status, payments.method),
      db.select({ value: count() }).from(members),
      db.select({ value: count() }).from(attendance).where(and(gte(attendance.checkIn, new Date(`${from}T00:00:00Z`)), sql`${attendance.checkIn} < ${new Date(`${to}T23:59:59.999Z`)}`)),
      db.select({ value: count() }).from(trainerBookings).where(and(gte(trainerBookings.startsAt, new Date(`${from}T00:00:00Z`)), sql`${trainerBookings.startsAt} < ${new Date(`${to}T23:59:59.999Z`)}`)),
    ]);
    const totalRevenue = paymentTotals.filter((row) => row.status === "paid").reduce((total, row) => total + num(row.amount), 0);
    return Response.json({ from, to, totalRevenue, totalMembers: num(memberCount[0]?.value), visits: num(attendanceCount[0]?.value), trainerBookings: num(bookingsCount[0]?.value), revenueByMonth: revenueByMonth.map((row) => ({ ...row, revenue: num(row.revenue) })), attendanceByDay, planPopularity, paymentTotals: paymentTotals.map((row) => ({ ...row, amount: num(row.amount) })) });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    if (status === 500) console.error("Report query failed", error);
    return Response.json({ error: status < 500 && error instanceof Error ? error.message : "Analytics are temporarily unavailable." }, { status });
  }
}

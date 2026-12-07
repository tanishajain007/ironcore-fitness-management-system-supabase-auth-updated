import { and, count, desc, eq, gte, lt, lte, or, sum } from "drizzle-orm";
import { db } from "@/db";
import {
  attendance,
  dietPlans,
  equipment,
  fitnessAssessments,
  memberDietPlans,
  memberWorkouts,
  membershipPlans,
  memberships,
  members,
  notifications,
  payments,
  profiles,
  trainerAssignments,
  trainerBookings,
  trainers,
  workoutPlans,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const number = (value: string | number | null | undefined) => Number(value ?? 0);

export async function GET() {
  try {
    const user = await requireUser();
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    const weekAhead = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    if (user.role === "admin") {
      const [memberCount, activeCount, expiredCount, newCount, trainerCount, revenue, monthRevenue, pendingCount, attendanceCount, expiryCount, latestPayments, latestMembers, upcomingBookings, equipmentCount, lowEquipment] = await Promise.all([
        db.select({ value: count() }).from(members),
        db.select({ value: count() }).from(memberships).where(and(eq(memberships.status, "active"), lte(memberships.startsAt, today), gte(memberships.expiresAt, today))),
        db.select({ value: count() }).from(memberships).where(or(eq(memberships.status, "expired"), and(eq(memberships.status, "active"), lt(memberships.expiresAt, today)))),
        db.select({ value: count() }).from(members).where(gte(members.registrationDate, monthStart)),
        db.select({ value: count() }).from(trainers).where(eq(trainers.active, true)),
        db.select({ value: sum(payments.amountInr) }).from(payments).where(eq(payments.status, "paid")),
        db.select({ value: sum(payments.amountInr) }).from(payments).where(and(eq(payments.status, "paid"), gte(payments.createdAt, new Date(`${monthStart}T00:00:00.000Z`)))),
        db.select({ value: count() }).from(payments).where(eq(payments.status, "pending")),
        db.select({ value: count() }).from(attendance).where(gte(attendance.checkIn, new Date(`${today}T00:00:00.000Z`))),
        db.select({ value: count() }).from(memberships).where(and(eq(memberships.status, "active"), gte(memberships.expiresAt, today), lte(memberships.expiresAt, weekAhead))),
        db.select({ id: payments.id, amountInr: payments.amountInr, status: payments.status, method: payments.method, createdAt: payments.createdAt, name: profiles.fullName, plan: membershipPlans.name, receiptNumber: payments.receiptNumber }).from(payments).innerJoin(members, eq(payments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).innerJoin(membershipPlans, eq(payments.planId, membershipPlans.id)).orderBy(desc(payments.createdAt)).limit(6),
        db.select({ id: members.id, memberCode: members.memberCode, name: profiles.fullName, email: profiles.email, createdAt: members.createdAt }).from(members).innerJoin(profiles, eq(members.profileId, profiles.id)).orderBy(desc(members.createdAt)).limit(6),
        db.select({ id: trainerBookings.id, startsAt: trainerBookings.startsAt, status: trainerBookings.status, trainer: trainers.name, member: profiles.fullName }).from(trainerBookings).innerJoin(trainers, eq(trainerBookings.trainerId, trainers.id)).innerJoin(members, eq(trainerBookings.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(and(gte(trainerBookings.startsAt, now), or(eq(trainerBookings.status, "pending"), eq(trainerBookings.status, "confirmed")))).orderBy(trainerBookings.startsAt).limit(5),
        db.select({ value: count() }).from(equipment),
        db.select({ id: equipment.id, name: equipment.name, quantity: equipment.quantity, status: equipment.status }).from(equipment).where(or(eq(equipment.status, "maintenance"), eq(equipment.status, "damaged"))).limit(5),
      ]);
      return Response.json({
        user,
        stats: {
          totalMembers: number(memberCount[0]?.value), activeMembers: number(activeCount[0]?.value), expiredMemberships: number(expiredCount[0]?.value),
          newRegistrations: number(newCount[0]?.value), totalTrainers: number(trainerCount[0]?.value), totalRevenue: number(revenue[0]?.value),
          monthlyRevenue: number(monthRevenue[0]?.value), pendingPayments: number(pendingCount[0]?.value), todayAttendance: number(attendanceCount[0]?.value),
          expiringSoon: number(expiryCount[0]?.value), equipmentCount: number(equipmentCount[0]?.value),
        },
        latestPayments, latestMembers, upcomingBookings, lowEquipment,
      });
    }

    if (user.role === "member" && user.memberId) {
      const memberId = user.memberId;
      const [membershipRows, paymentRows, visitCount, attendanceRows, trainerRows, bookingRows, assessmentRows, workoutRows, dietRows, noticeRows] = await Promise.all([
        db.select({ membership: memberships, plan: membershipPlans }).from(memberships).innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id)).where(eq(memberships.memberId, memberId)).orderBy(desc(memberships.createdAt)).limit(5),
        db.select({ id: payments.id, amountInr: payments.amountInr, status: payments.status, method: payments.method, createdAt: payments.createdAt, plan: membershipPlans.name, receiptNumber: payments.receiptNumber, verificationNote: payments.verificationNote }).from(payments).innerJoin(membershipPlans, eq(payments.planId, membershipPlans.id)).where(eq(payments.memberId, memberId)).orderBy(desc(payments.createdAt)).limit(5),
        db.select({ value: count() }).from(attendance).where(eq(attendance.memberId, memberId)),
        db.select({ id: attendance.id, checkIn: attendance.checkIn, checkOut: attendance.checkOut }).from(attendance).where(eq(attendance.memberId, memberId)).orderBy(desc(attendance.checkIn)).limit(7),
        db.select({ id: trainers.id, name: trainers.name, specialization: trainers.specialization, photoUrl: trainers.photoUrl }).from(trainerAssignments).innerJoin(trainers, eq(trainerAssignments.trainerId, trainers.id)).where(eq(trainerAssignments.memberId, memberId)).limit(1),
        db.select({ id: trainerBookings.id, startsAt: trainerBookings.startsAt, status: trainerBookings.status, trainer: trainers.name, trainerId: trainers.id }).from(trainerBookings).innerJoin(trainers, eq(trainerBookings.trainerId, trainers.id)).where(and(eq(trainerBookings.memberId, memberId), gte(trainerBookings.startsAt, now))).orderBy(trainerBookings.startsAt).limit(5),
        db.select().from(fitnessAssessments).where(eq(fitnessAssessments.memberId, memberId)).orderBy(desc(fitnessAssessments.assessedAt)).limit(8),
        db.select({ id: memberWorkouts.id, assignedAt: memberWorkouts.createdAt, title: workoutPlans.title, description: workoutPlans.description, difficulty: workoutPlans.difficulty }).from(memberWorkouts).innerJoin(workoutPlans, eq(memberWorkouts.planId, workoutPlans.id)).where(and(eq(memberWorkouts.memberId, memberId), eq(memberWorkouts.active, true))).orderBy(desc(memberWorkouts.createdAt)).limit(5),
        db.select({ id: memberDietPlans.id, assignedAt: memberDietPlans.createdAt, title: dietPlans.title, description: dietPlans.description, meals: dietPlans.meals }).from(memberDietPlans).innerJoin(dietPlans, eq(memberDietPlans.planId, dietPlans.id)).where(and(eq(memberDietPlans.memberId, memberId), eq(memberDietPlans.active, true))).orderBy(desc(memberDietPlans.createdAt)).limit(5),
        db.select().from(notifications).where(eq(notifications.profileId, user.id)).orderBy(desc(notifications.createdAt)).limit(8),
      ]);
      const activeMembership = membershipRows.find(({ membership }) => membership.status === "active" && membership.startsAt && membership.startsAt <= today && membership.expiresAt && membership.expiresAt >= today)?.membership ?? null;
      return Response.json({
        user,
        stats: { totalVisits: number(visitCount[0]?.value), unreadNotifications: noticeRows.filter((notice) => !notice.readAt).length },
        currentMembership: activeMembership ? { ...activeMembership, plan: membershipRows.find((row) => row.membership.id === activeMembership.id)?.plan } : null,
        memberships: membershipRows,
        payments: paymentRows,
        attendance: attendanceRows,
        trainers: trainerRows,
        bookings: bookingRows,
        assessments: assessmentRows,
        workouts: workoutRows,
        diets: dietRows,
        notifications: noticeRows,
      });
    }

    if (user.role === "trainer" && user.trainerId) {
      const [assignmentRows, bookingRows, assessmentRows, workoutRows, dietRows] = await Promise.all([
        db.select({ id: members.id, memberCode: members.memberCode, name: profiles.fullName, email: profiles.email }).from(trainerAssignments).innerJoin(members, eq(trainerAssignments.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(eq(trainerAssignments.trainerId, user.trainerId)).limit(100),
        db.select({ id: trainerBookings.id, startsAt: trainerBookings.startsAt, durationMinutes: trainerBookings.durationMinutes, status: trainerBookings.status, member: profiles.fullName, memberId: members.id }).from(trainerBookings).innerJoin(members, eq(trainerBookings.memberId, members.id)).innerJoin(profiles, eq(members.profileId, profiles.id)).where(and(eq(trainerBookings.trainerId, user.trainerId), gte(trainerBookings.startsAt, now))).orderBy(trainerBookings.startsAt).limit(20),
        db.select({ value: count() }).from(fitnessAssessments).where(eq(fitnessAssessments.trainerId, user.trainerId)),
        db.select({ id: workoutPlans.id, title: workoutPlans.title, description: workoutPlans.description, active: workoutPlans.active }).from(workoutPlans).where(eq(workoutPlans.active, true)).limit(20),
        db.select({ id: dietPlans.id, title: dietPlans.title, description: dietPlans.description }).from(dietPlans).where(eq(dietPlans.active, true)).limit(20),
      ]);
      return Response.json({ user, stats: { assignedMembers: assignmentRows.length, upcomingSessions: bookingRows.length, assessmentsCreated: number(assessmentRows[0]?.value) }, members: assignmentRows, bookings: bookingRows, workouts: workoutRows, diets: dietRows });
    }

    return Response.json({ error: "Your account is not linked to a gym member or trainer record." }, { status: 409 });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 500;
    const message = status < 500 && error instanceof Error ? error.message : "Dashboard data is temporarily unavailable.";
    if (status >= 500) console.error("Dashboard query failed", error);
    return Response.json({ error: message }, { status });
  }
}

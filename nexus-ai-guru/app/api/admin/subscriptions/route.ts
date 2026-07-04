import { NextResponse } from "next/server";
import { subscriptionsStore, PLAN_PRICES, type PlanId } from "@/lib/subscriptions-store";
import { studentsStore } from "@/lib/students-store";
import { withApiErrorHandling } from "@/lib/api-error";

// Always hit Firestore live — never statically prerendered at build time.
export const dynamic = "force-dynamic";

// GET /api/admin/subscriptions — full payment/subscription list for the admin Subscriptions page
export async function GET() {
  return withApiErrorHandling("GET /api/admin/subscriptions", async () => {
    const subs = await subscriptionsStore.all();
    const stats = await subscriptionsStore.stats();
    const revenueByDay = await subscriptionsStore.revenueByDay(30);
    return NextResponse.json({ subscriptions: subs, stats, revenueByDay });
  });
}

// POST /api/admin/subscriptions — manually record a subscription
// (until Razorpay webhooks are wired up, admin can log payments taken
// outside the app — cash, bank transfer, etc. — here)
export async function POST(req: Request) {
  return withApiErrorHandling("POST /api/admin/subscriptions", async () => {
    const { studentId, plan } = await req.json();
    if (!studentId || !plan) {
      return NextResponse.json({ error: "studentId and plan are required." }, { status: 400 });
    }
    const student = await studentsStore.byId(studentId);
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + (plan === "family_annual" ? 12 : 1));

    const record = await subscriptionsStore.create({
      studentId, studentEmail: student.email, studentName: student.name,
      plan: plan as PlanId, amountPaise: PLAN_PRICES[plan as PlanId] || 0,
      status: "active",
      startedAt: now.toISOString(),
      currentPeriodEnd: periodEnd.toISOString(),
    });
    return NextResponse.json({ subscription: record }, { status: 201 });
  });
}

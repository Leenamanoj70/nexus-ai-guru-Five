/**
 * Subscriptions / payments store — backed by Firestore.
 *
 * NOT WIRED TO REAL RAZORPAY YET — this schema is designed to match what
 * a Razorpay webhook payload gives you (order/payment IDs, amount, status),
 * so when billing goes live, /api/billing/webhook just needs to call
 * subscriptionsStore.create()/update() with real data instead of test data.
 * See README for the wiring checklist.
 */
import { collectionHelpers } from "./firestore-collection";

export type SubscriptionStatus = "active" | "cancelled" | "past_due" | "trialing";
export type PlanId = "family_monthly" | "family_annual";

export interface SubscriptionRecord {
  id:              string;
  studentId:       string;
  studentEmail:    string;
  studentName:     string;
  plan:            PlanId;
  amountPaise:     number;    // Razorpay convention — smallest currency unit
  status:          SubscriptionStatus;
  razorpayOrderId?:string;
  razorpayPaymentId?: string;
  startedAt:       string;    // ISO date
  currentPeriodEnd:string;    // ISO date
  cancelledAt?:    string;
}

const col = collectionHelpers<SubscriptionRecord>("subscriptions");

export const PLAN_PRICES: Record<PlanId, number> = {
  family_monthly: 29900,   // ₹299.00
  family_annual:  299900,  // ₹2,999.00
};

export const subscriptionsStore = {
  all: col.all,
  byId: col.byId,

  async byStudent(studentId: string): Promise<SubscriptionRecord[]> {
    return col.where("studentId", studentId);
  },

  create: col.create,
  update: col.update,

  async cancel(id: string) {
    return col.update(id, { status: "cancelled", cancelledAt: new Date().toISOString() });
  },

  // ── Aggregate stats for the admin dashboard ──
  async stats() {
    const subs = await col.all();
    const active = subs.filter(s => s.status === "active" || s.status === "trialing");

    // MRR: normalize annual plans to a monthly figure
    const mrrPaise = active.reduce((sum, s) => {
      const monthly = s.plan === "family_annual" ? s.amountPaise / 12 : s.amountPaise;
      return sum + monthly;
    }, 0);

    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const cancelledLast30d = subs.filter(
      s => s.cancelledAt && now - new Date(s.cancelledAt).getTime() < 30 * DAY,
    ).length;
    const activeStart30dAgo = active.length + cancelledLast30d; // rough churn base
    const churnRate = activeStart30dAgo > 0 ? cancelledLast30d / activeStart30dAgo : 0;

    return {
      totalSubscriptions: subs.length,
      activeSubscriptions: active.length,
      mrrPaise,
      churnRate,
    };
  },

  // Revenue collected per day for the last N days — feeds the dashboard chart.
  async revenueByDay(days = 30): Promise<{ date: string; amountPaise: number }[]> {
    const subs = await col.all();
    const buckets: Record<string, number> = {};
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      buckets[d.toISOString().slice(0, 10)] = 0;
    }
    for (const s of subs) {
      const day = s.startedAt.slice(0, 10);
      if (day in buckets) buckets[day] += s.amountPaise;
    }
    return Object.entries(buckets).map(([date, amountPaise]) => ({ date, amountPaise }));
  },
};

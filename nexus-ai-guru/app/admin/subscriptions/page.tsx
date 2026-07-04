"use client";
import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Loader2 } from "lucide-react";
import { Card, PageHeader, StatCard, EmptyState } from "@/components/ui";

interface Subscription {
  id: string; studentName: string; studentEmail: string; plan: string;
  amountPaise: number; status: string; startedAt: string; currentPeriodEnd: string;
}

function formatRupees(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN")}`; }
function formatShortDate(iso: string) { const d = new Date(iso); return `${d.getDate()}/${d.getMonth() + 1}`; }

const STATUS_COLOR: Record<string, string> = {
  active: "text-marigold", trialing: "text-blue", cancelled: "text-terracotta", past_due: "text-terracotta",
};

export default function AdminSubscriptionsPage() {
  const [subs,    setSubs]    = useState<Subscription[]>([]);
  const [stats,   setStats]   = useState<{ totalSubscriptions: number; activeSubscriptions: number; mrrPaise: number; churnRate: number } | null>(null);
  const [revenue, setRevenue] = useState<{ date: string; amountPaise: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/subscriptions")
      .then(r => r.json())
      .then(d => { setSubs(d.subscriptions || []); setStats(d.stats); setRevenue(d.revenueByDay || []); })
      .finally(() => setLoading(false));
  }, []);

  const chartData = revenue.map(d => ({ label: formatShortDate(d.date), rupees: d.amountPaise / 100 }));

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Subscriptions & billing" />

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="MRR" value={formatRupees(stats.mrrPaise)} />
          <StatCard label="Active" value={String(stats.activeSubscriptions)} />
          <StatCard label="Total ever" value={String(stats.totalSubscriptions)} />
          <StatCard label="Churn rate" value={`${(stats.churnRate * 100).toFixed(1)}%`} />
        </div>
      )}

      <Card className="mb-6">
        <div className="mb-4 font-display text-base text-chalk">Revenue — last 30 days</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#284134" />
            <XAxis dataKey="label" stroke="#b9c4ba" fontSize={11} tickLine={false} />
            <YAxis stroke="#b9c4ba" fontSize={11} tickLine={false} tickFormatter={v => `₹${v}`} />
            <Tooltip contentStyle={{ background: "#1f3328", border: "1px solid #284134", borderRadius: 8, fontSize: 12 }}
              formatter={(v: any) => [`₹${Number(v).toLocaleString("en-IN")}`, "Revenue"]} />
            <Bar dataKey="rupees" fill="#e8a33d" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {loading && (
        <div className="flex items-center gap-2 py-8 text-sm text-chalkdim">
          <Loader2 size={16} className="animate-spin" /> Loading subscriptions…
        </div>
      )}

      {!loading && subs.length === 0 && (
        <EmptyState text="No subscriptions recorded yet. Wire up Razorpay, or log payments manually from a student's profile." />
      )}

      {!loading && subs.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-board3 text-left font-mono text-[10px] uppercase tracking-wider text-chalkdim">
                <th className="pb-2 pr-4">Student</th>
                <th className="pb-2 pr-4">Plan</th>
                <th className="pb-2 pr-4">Amount</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Started</th>
                <th className="pb-2">Renews / ended</th>
              </tr>
            </thead>
            <tbody>
              {subs.map(s => (
                <tr key={s.id} className="border-b border-board3 last:border-0">
                  <td className="py-2.5 pr-4">
                    <div className="text-chalk">{s.studentName}</div>
                    <div className="font-mono text-[10px] text-chalkdim">{s.studentEmail}</div>
                  </td>
                  <td className="py-2.5 pr-4 text-chalkdim">{s.plan.replace("_", " ")}</td>
                  <td className="py-2.5 pr-4 text-chalk">{formatRupees(s.amountPaise)}</td>
                  <td className={`py-2.5 pr-4 font-mono text-[11px] ${STATUS_COLOR[s.status] || "text-chalkdim"}`}>{s.status}</td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-chalkdim">{new Date(s.startedAt).toLocaleDateString("en-IN")}</td>
                  <td className="py-2.5 font-mono text-[11px] text-chalkdim">{new Date(s.currentPeriodEnd).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

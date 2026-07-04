"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import {
  Loader2, Target, BookOpen, TrendingDown, CalendarClock,
  Gauge, Layers,
} from "lucide-react";

interface Analytics {
  student: { name: string; className: string; syllabus: string };
  learningObjectives: { subject: string; materialTitle: string; objective: string }[];
  bloomsMapping: { level: string; attempts: number; accuracyPct: number | null }[];
  competencyMapping: { attempts: number; accuracyPct: number | null };
  weakTopics: { topic: string; subject: string; attempts: number; accuracyPct: number }[];
  studyPlan: { revise: string[]; continue: string[] };
  dueForRevision: { topic: string; daysSinceLastActivity: number }[];
  masteryBySubject: { subject: string; masteryScore: number; completionPct: number; quizAccuracyPct: number | null }[];
  readinessBySubject: { subject: string; readiness: string; masteryScore: number }[];
}

const BLOOMS_LABELS: Record<string, string> = {
  remember: "Remember", understand: "Understand", apply: "Apply",
  analyze: "Analyze", evaluate: "Evaluate", create: "Create",
};

const READINESS_COLOR: Record<string, string> = {
  "On Track": "text-marigold border-marigold/40 bg-marigold/10",
  "Needs More Practice": "text-blue border-blue/40 bg-blue/10",
  "Needs Focused Revision": "text-terracotta border-terracotta/40 bg-terracotta/10",
};

export default function ChildProgressPage({ params }: { params: { childId: string } }) {
  const router = useRouter();
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(async (d) => {
      if (!d.session || d.session.role !== "parent") { router.push("/login"); return; }
      const res = await fetch(`/api/parent/child-analytics?parentId=${d.session.userId}&studentId=${params.childId}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error || "Could not load progress."); setLoading(false); return; }
      setData(json);
      setLoading(false);
    });
  }, [router, params.childId]);

  if (loading) return <div className="flex items-center gap-2 py-10 text-sm text-chalkdim"><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  if (error || !data) return <Card><p className="text-sm text-terracotta">{error || "Could not load this child's progress."}</p></Card>;

  return (
    <div>
      <PageHeader eyebrow="Progress" title={`${data.student.name}'s progress`} subtitle={`Class ${data.student.className}`} />

      {/* Mastery Score + Exam Readiness — the headline numbers, per subject */}
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
          <Gauge size={16} className="text-marigold" /> Mastery score &amp; exam readiness
        </div>
        <p className="mb-3 text-xs text-chalkdim">
          Mastery score = 50% chapters completed + 50% quiz accuracy, per subject. Readiness is a
          simple guide from that score, not a scientific prediction.
        </p>
        {data.masteryBySubject.length === 0 ? (
          <Card><p className="text-sm text-chalkdim">No Study Materials activity yet.</p></Card>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {data.masteryBySubject.map(m => {
              const readiness = data.readinessBySubject.find(r => r.subject === m.subject);
              return (
                <Card key={m.subject} className="py-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm text-chalk">{m.subject}</span>
                    <span className="font-mono text-lg text-marigold">{m.masteryScore}</span>
                  </div>
                  <div className="mb-2 h-1.5 w-full rounded-full bg-board3 overflow-hidden">
                    <div className="h-full bg-marigold" style={{ width: `${m.masteryScore}%` }} />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-chalkdim">
                    <span>{m.completionPct}% covered{m.quizAccuracyPct !== null ? ` · ${m.quizAccuracyPct}% quiz accuracy` : ""}</span>
                    {readiness && (
                      <span className={`rounded-full border px-2 py-0.5 ${READINESS_COLOR[readiness.readiness]}`}>
                        {readiness.readiness}
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Weak Topic Analysis */}
      {data.weakTopics.length > 0 && (
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
            <TrendingDown size={16} className="text-terracotta" /> Topics needing attention
          </div>
          <div className="flex flex-col gap-2">
            {data.weakTopics.map((t, i) => (
              <Card key={i} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="text-sm text-chalk">{t.topic}</div>
                  <div className="font-mono text-[10px] text-chalkdim">{t.subject} · {t.attempts} attempts</div>
                </div>
                <span className="font-mono text-sm text-terracotta">{t.accuracyPct}%</span>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Personalized Study Plan */}
      {(data.studyPlan.revise.length > 0 || data.studyPlan.continue.length > 0) && (
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
            <Target size={16} className="text-marigold" /> Recommended next steps
          </div>
          <Card>
            <ul className="flex flex-col gap-1.5 text-sm text-chalkdim">
              {data.studyPlan.revise.map((s, i) => <li key={`r${i}`}>🔁 {s}</li>)}
              {data.studyPlan.continue.map((s, i) => <li key={`c${i}`}>➡️ {s}</li>)}
            </ul>
          </Card>
        </div>
      )}

      {/* Revision Schedule */}
      {data.dueForRevision.length > 0 && (
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
            <CalendarClock size={16} className="text-blue" /> Due for revision
          </div>
          <Card>
            <ul className="flex flex-col gap-1.5 text-sm text-chalkdim">
              {data.dueForRevision.slice(0, 6).map((t, i) => (
                <li key={i}>{t.topic} — last practiced {t.daysSinceLastActivity} days ago</li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {/* Bloom's Taxonomy + Competency Mapping */}
      {data.bloomsMapping.length > 0 && (
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
            <Layers size={16} className="text-marigold" /> Bloom's Taxonomy breakdown
          </div>
          <Card>
            <div className="flex flex-col gap-2">
              {data.bloomsMapping.map(b => (
                <div key={b.level} className="flex items-center justify-between">
                  <span className="text-sm text-chalk">{BLOOMS_LABELS[b.level] || b.level}</span>
                  <span className="font-mono text-[11px] text-chalkdim">
                    {b.attempts} attempts{b.accuracyPct !== null ? ` · ${b.accuracyPct}% correct` : ""}
                  </span>
                </div>
              ))}
            </div>
            {data.competencyMapping.attempts > 0 && (
              <div className="mt-3 border-t border-board3 pt-3 text-xs text-chalkdim">
                <b className="text-chalk">Competency-based questions</b> (Apply/Analyze/Evaluate/Create): {data.competencyMapping.attempts} attempts, {data.competencyMapping.accuracyPct}% correct.
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Learning Objectives — what's actually been covered */}
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
          <BookOpen size={16} className="text-marigold" /> What they've learned
        </div>
        {data.learningObjectives.length === 0 ? (
          <Card><p className="text-sm text-chalkdim">Nothing completed yet.</p></Card>
        ) : (
          <Card>
            <ul className="flex flex-col gap-1.5 text-sm text-chalkdim max-h-64 overflow-y-auto">
              {data.learningObjectives.map((o, i) => (
                <li key={i}>✓ {o.objective} <span className="font-mono text-[10px] text-chalkdim opacity-60">({o.subject})</span></li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <div className="rounded-lg border border-board3 bg-board2 px-3.5 py-3 text-xs text-chalkdim">
        This reflects Study Materials activity only — quick one-off lessons from Classroom's topic
        picker or Teach-from-textbook are saved on your child's own device and aren't visible here.
      </div>
    </div>
  );
}

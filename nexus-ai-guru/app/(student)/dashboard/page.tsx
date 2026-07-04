"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Sparkles, TrendingUp, Flame, Download, ArrowRight } from "lucide-react";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { studentSession, type StudentProfile, type LessonRecord } from "@/lib/student-session";
import { SetupChecklist } from "@/components/SetupChecklist";
import { NewMaterialsIndicator } from "@/components/NewMaterialsIndicator";

const QUICK_TOPICS = [
  { label: "Fractions",          grade: "6" },
  { label: "Linear Equations",   grade: "8" },
  { label: "Area of a Circle",   grade: "7" },
  { label: "Quadratic Equations",grade: "10" },
  { label: "Trigonometry Basics",grade: "10" },
];

const BOARD_LABELS: Record<string, string> = {
  cbse: "CBSE", kerala: "Kerala", tamilnadu: "Tamil Nadu", karnataka: "Karnataka",
};

export default function StudentDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [history, setHistory] = useState<LessonRecord[]>([]);

  useEffect(() => {
    const p = studentSession.get();
    if (!p) { router.push("/login"); return; }
    setProfile(p);
    setHistory(studentSession.getHistory());
  }, [router]);

  if (!profile) return null;

  const streak       = studentSession.streakDays();
  const totalLessons = history.length;
  const thisWeek     = history.filter(h => {
    const d = new Date(h.completedAt);
    const now = new Date();
    const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
    return d >= weekAgo;
  }).length;

  function classroomUrl(extraParams?: Record<string, string>) {
    const p = new URLSearchParams({
      name: profile!.name,
      board: profile!.syllabus,
      grade: profile!.grade,
      language: profile!.languageId,
      ...extraParams,
    });
    return `/classroom?${p.toString()}`;
  }

  function timeAgo(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60)  return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)   return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  return (
    <div>
      <PageHeader
        eyebrow={`Class ${profile.className} · ${BOARD_LABELS[profile.syllabus] || profile.syllabus}`}
        title={`Welcome back, ${profile.name.split(" ")[0]}! 👋`}
      />

      <NewMaterialsIndicator variant="banner" />

      {/* Stats row */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Total lessons" value={String(totalLessons)} />
        <StatCard label="This week"     value={String(thisWeek)} />
        <StatCard label="Day streak 🔥" value={streak > 0 ? `${streak}` : "0"} />
      </div>

      {/* Setup checklist — Gemini key, Local Brain, Download Syllabus */}
      <SetupChecklist />

      {/* Start a class — big CTA */}
      <Link href={classroomUrl()} className="group mb-6 block">
        <Card className="flex items-center justify-between hover:border-marigold transition-colors">
          <div>
            <div className="flex items-center gap-2 font-display text-xl text-marigold">
              <BookOpen size={20} /> Start today&apos;s lesson
            </div>
            <div className="mt-1 text-sm text-chalkdim">Pick any maths topic or upload a textbook page</div>
          </div>
          <ArrowRight size={20} className="text-chalkdim group-hover:text-marigold transition-colors" />
        </Card>
      </Link>

      <div className="grid gap-6 md:grid-cols-2">

        {/* Quick topic shortcuts */}
        <div>
          <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
            <Sparkles size={16} className="text-marigold" /> Quick start
          </div>
          <div className="flex flex-col gap-2">
            {QUICK_TOPICS.filter(t => t.grade === profile.grade || true).slice(0, 4).map(t => (
              <Link key={t.label} href={classroomUrl()}>
                <Card className="flex items-center justify-between py-3 hover:border-marigold/60 cursor-pointer transition-colors">
                  <span className="text-sm text-chalk">{t.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-chalkdim">Class {t.grade}</span>
                    <ArrowRight size={12} className="text-chalkdim" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Right column: lesson history + study materials */}
        <div className="flex flex-col gap-6">

          {/* Recent lessons */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-base text-chalk">
                <TrendingUp size={16} className="text-marigold" /> Recent lessons
              </div>
              {history.length > 0 && (
                <Link href="/progress" className="font-mono text-[11px] text-chalkdim hover:text-marigold">
                  See all →
                </Link>
              )}
            </div>
            {history.length === 0 ? (
              <Card>
                <p className="text-sm text-chalkdim">
                  No lessons yet. <Link href={classroomUrl()} className="text-marigold">Start your first one →</Link>
                </p>
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {history.slice(0, 4).map(h => (
                  <Card key={h.id} className="flex items-center justify-between py-3">
                    <span className="text-sm text-chalk">{h.topic}</span>
                    <span className="font-mono text-[10px] text-chalkdim">{timeAgo(h.completedAt)}</span>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Study materials shortcut */}
          <div>
            <div className="mb-3 flex items-center gap-2 font-display text-base text-chalk">
              <Download size={16} className="text-marigold" /> Study materials
            </div>
            <Link href={`/materials?board=${profile.syllabus}&grade=${profile.grade}&name=${profile.name}`}>
              <Card className="flex items-center justify-between hover:border-marigold transition-colors">
                <span className="text-sm text-chalkdim">Notes, quizzes &amp; lesson plans from your teacher</span>
                <ArrowRight size={14} className="text-chalkdim" />
              </Card>
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}

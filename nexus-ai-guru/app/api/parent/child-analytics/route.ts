import { NextResponse } from "next/server";
import { parentLinksStore } from "@/lib/parent-links-store";
import { studentsStore } from "@/lib/students-store";
import { studyMaterialsStore } from "@/lib/study-materials-store";
import { COMPETENCY_BLOOMS_LEVELS, BLOOMS_LEVELS, type BloomsLevel } from "@/lib/study-material-schema";
import { withApiErrorHandling } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const MIN_ATTEMPTS_FOR_WEAK_TOPIC = 2; // avoid one lucky/unlucky guess mislabeling a topic
const REVISION_DUE_DAYS = 7;

/**
 * GET /api/parent/child-analytics?parentId=xxx&studentId=yyy
 *
 * All 8 requested analytics, computed from real Study Materials data —
 * completionLog timestamps, quizAttempts (with Bloom's tagging), segment
 * titles. Nothing here is simulated or invented; every number traces
 * back to something the student actually did.
 *
 * SECURITY: verifies parentId genuinely has a link to studentId before
 * returning anything — without this, any parent could view any
 * student's data just by guessing/passing a different studentId.
 */
export async function GET(req: Request) {
  return withApiErrorHandling("GET /api/parent/child-analytics", async () => {
    const { searchParams } = new URL(req.url);
    const parentId  = searchParams.get("parentId");
    const studentId = searchParams.get("studentId");
    if (!parentId || !studentId) {
      return NextResponse.json({ error: "parentId and studentId are required." }, { status: 400 });
    }

    const link = await parentLinksStore.findLinkForParent(parentId, studentId);
    if (!link) {
      return NextResponse.json({ error: "This child isn't linked to your account." }, { status: 403 });
    }

    const student = await studentsStore.byId(studentId);
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });

    const materials = await studyMaterialsStore.byStudent(studentId);

    // ── 1. Learning Objectives — what's genuinely been completed ──
    const learningObjectives = materials.flatMap(m =>
      m.segments
        .filter(s => m.progress.completedSegmentIds.includes(s.id))
        .map(s => ({ subject: m.subject, materialTitle: m.title, objective: s.heading })),
    );

    // ── Flatten every quiz attempt across every material, once, reused below ──
    type FlatAttempt = { subject: string; segmentHeading: string; correct: boolean; attemptedAt: string; bloomsLevel?: BloomsLevel };
    const allAttempts: FlatAttempt[] = materials.flatMap(m =>
      (m.progress.quizAttempts || []).map(a => ({
        subject: m.subject, segmentHeading: a.segmentHeading, correct: a.correct,
        attemptedAt: a.attemptedAt, bloomsLevel: a.bloomsLevel,
      })),
    );

    // ── 2. Bloom's Taxonomy Mapping — real distribution across actual attempts ──
    const bloomsMapping = BLOOMS_LEVELS.map(level => {
      const atLevel = allAttempts.filter(a => a.bloomsLevel === level);
      const correct = atLevel.filter(a => a.correct).length;
      return {
        level, attempts: atLevel.length,
        accuracyPct: atLevel.length > 0 ? Math.round((correct / atLevel.length) * 100) : null,
      };
    }).filter(b => b.attempts > 0); // only show levels the child has actually been tested on

    // ── 3. Competency Mapping — derived from Bloom's Apply/Analyze/Evaluate/Create ──
    const competencyAttempts = allAttempts.filter(a => a.bloomsLevel && COMPETENCY_BLOOMS_LEVELS.includes(a.bloomsLevel));
    const competencyMapping = {
      attempts: competencyAttempts.length,
      accuracyPct: competencyAttempts.length > 0
        ? Math.round((competencyAttempts.filter(a => a.correct).length / competencyAttempts.length) * 100)
        : null,
    };

    // ── 4. Weak Topic Analysis — real accuracy per topic, worst first ──
    const byTopic = new Map<string, { subject: string; attempts: FlatAttempt[] }>();
    for (const a of allAttempts) {
      const key = a.segmentHeading;
      if (!byTopic.has(key)) byTopic.set(key, { subject: a.subject, attempts: [] });
      byTopic.get(key)!.attempts.push(a);
    }
    const topicAccuracy = Array.from(byTopic.entries())
      .filter(([, v]) => v.attempts.length >= MIN_ATTEMPTS_FOR_WEAK_TOPIC)
      .map(([topic, v]) => ({
        topic, subject: v.subject, attempts: v.attempts.length,
        accuracyPct: Math.round((v.attempts.filter(a => a.correct).length / v.attempts.length) * 100),
      }))
      .sort((a, b) => a.accuracyPct - b.accuracyPct);
    const weakTopics = topicAccuracy.filter(t => t.accuracyPct < 60).slice(0, 5);

    // ── 5. Personalized Study Plan — real, derived recommendations, not invented ──
    const incompleteMaterials = materials
      .filter(m => m.progress.unlockedIndex < m.segments.length)
      .map(m => ({ subject: m.subject, title: m.title, segmentsRemaining: m.segments.length - m.progress.unlockedIndex }));
    const studyPlan = {
      revise: weakTopics.slice(0, 3).map(t => `Revise "${t.topic}" (${t.subject}) — ${t.accuracyPct}% accuracy so far`),
      continue: incompleteMaterials.slice(0, 3).map(m => `Continue "${m.title}" (${m.subject}) — ${m.segmentsRemaining} segment${m.segmentsRemaining !== 1 ? "s" : ""} left`),
    };

    // ── 6. Revision Schedule — topics not touched in REVISION_DUE_DAYS+ ──
    const now = Date.now();
    const lastActivityByTopic = new Map<string, number>();
    for (const a of allAttempts) {
      const t = new Date(a.attemptedAt).getTime();
      if (!lastActivityByTopic.has(a.segmentHeading) || t > lastActivityByTopic.get(a.segmentHeading)!) {
        lastActivityByTopic.set(a.segmentHeading, t);
      }
    }
    const dueForRevision = Array.from(lastActivityByTopic.entries())
      .map(([topic, lastMs]) => ({ topic, daysSinceLastActivity: Math.floor((now - lastMs) / (1000 * 60 * 60 * 24)) }))
      .filter(t => t.daysSinceLastActivity >= REVISION_DUE_DAYS)
      .sort((a, b) => b.daysSinceLastActivity - a.daysSinceLastActivity);

    // ── 7. Mastery Score — per subject, transparent formula: 50% completion + 50% quiz accuracy ──
    const subjects = Array.from(new Set(materials.map(m => m.subject)));
    const masteryBySubject = subjects.map(subject => {
      const subjMaterials = materials.filter(m => m.subject === subject);
      const totalSegs = subjMaterials.reduce((s, m) => s + m.segments.length, 0);
      const doneSegs  = subjMaterials.reduce((s, m) => s + m.progress.completedSegmentIds.length, 0);
      const completionPct = totalSegs > 0 ? (doneSegs / totalSegs) * 100 : 0;

      const subjAttempts = allAttempts.filter(a => a.subject === subject);
      const accuracyPct = subjAttempts.length > 0
        ? (subjAttempts.filter(a => a.correct).length / subjAttempts.length) * 100
        : completionPct; // no quiz data yet — don't punish the score, just use completion alone

      const masteryScore = Math.round(0.5 * completionPct + 0.5 * accuracyPct);
      return { subject, masteryScore, completionPct: Math.round(completionPct), quizAccuracyPct: subjAttempts.length > 0 ? Math.round(accuracyPct) : null };
    });

    // ── 8. Estimated Exam Readiness — transparent heuristic label, not a scientific prediction ──
    const readinessBySubject = masteryBySubject.map(m => {
      const subjWeakTopics = weakTopics.filter(t => t.subject === m.subject).length;
      let readiness: "On Track" | "Needs More Practice" | "Needs Focused Revision";
      if (m.masteryScore >= 80 && subjWeakTopics === 0) readiness = "On Track";
      else if (m.masteryScore >= 50) readiness = "Needs More Practice";
      else readiness = "Needs Focused Revision";
      return { subject: m.subject, readiness, masteryScore: m.masteryScore };
    });

    return NextResponse.json({
      student: { name: student.name, className: student.className, syllabus: student.syllabus },
      learningObjectives,
      bloomsMapping,
      competencyMapping,
      weakTopics,
      studyPlan,
      dueForRevision,
      masteryBySubject,
      readinessBySubject,
    });
  });
}

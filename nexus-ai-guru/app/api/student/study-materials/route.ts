import { NextResponse } from "next/server";
import { studyMaterialsStore } from "@/lib/study-materials-store";
import { studySegmentsSystemPrompt } from "@/lib/content-generators";
import { callGeminiWithImage } from "@/lib/teacher-prompts";
import { isValidSegments, STUDY_SUBJECTS, segmentsToMarkdown } from "@/lib/study-material-schema";
import { uploadToGCS } from "@/lib/storage/gcs";
import { materialsStore } from "@/lib/materials-store";
import { withApiErrorHandling } from "@/lib/api-error";
import { parseAiJson } from "@/lib/safe-json";
import { nanoid } from "nanoid";

// Always live — hits Gemini + Firestore + GCS on every call.
export const dynamic = "force-dynamic";

// GET /api/student/study-materials?studentId=xxx — the student's own prepared materials
export async function GET(req: Request) {
  return withApiErrorHandling("GET /api/student/study-materials", async () => {
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) return NextResponse.json({ error: "studentId is required." }, { status: 400 });
    const materials = await studyMaterialsStore.byStudent(studentId);
    return NextResponse.json({ materials });
  });
}

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB — a single textbook page photo/PDF page

// Roman-numeral class → numeric grade, matching the admin materials
// store's "grades" convention — same small mapping used elsewhere
// (app/api/student/study-materials/[id]/generate-extra/route.ts).
const CLASS_TO_GRADE: Record<string, string> = {
  V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12",
};

/**
 * POST /api/student/study-materials
 * multipart/form-data: file, studentId, className, syllabus, subject,
 *                       sourceLanguage, targetLanguage
 *
 * This is the "kitchen" — a student uploads a textbook page and asks for
 * it to be prepared into a structured, multi-segment study material.
 * Generation is server-side (server's GEMINI_API_KEY, not BYOK) because
 * the result has to be written to Firestore via the Admin SDK anyway.
 *
 * TWO SAVE TARGETS, always, no blocking:
 *   1. The student's own personal record (study_materials).
 *   2. The shared admin-published pool (materials), auto-published
 *      immediately, no review step (an explicit, informed decision —
 *      see the "Study Materials contribute to a shared library" section
 *      of the README for the fuller reasoning and the tradeoff accepted).
 *
 * Duplicate detection is now advisory, not a block: /study-materials
 * proactively shows a browsable "Available for your class" list (see
 * GET /api/student/materials?board=X&grade=Y — the existing, broader
 * published-materials query, reused as-is) with a textbook-page preview
 * per item so the student can visually confirm it's really their
 * textbook before choosing to download instead of generating their own.
 * Generation always proceeds regardless — no check blocks it here.
 */
export async function POST(req: Request) {
  return withApiErrorHandling("POST /api/student/study-materials", async () => {
    const form = await req.formData();
    const file           = form.get("file");
    const studentId       = form.get("studentId")     as string;
    const className        = form.get("className")      as string;
    const syllabus          = form.get("syllabus")        as string;
    const subject            = form.get("subject")          as string;
    const sourceLanguage      = form.get("sourceLanguage")    as string;
    const targetLanguage       = form.get("targetLanguage")     as string;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    const required = { studentId, className, syllabus, subject, sourceLanguage, targetLanguage };
    const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
    if (missing.length > 0) {
      return NextResponse.json({ error: `Missing: ${missing.join(", ")}` }, { status: 400 });
    }
    if (!STUDY_SUBJECTS.includes(subject as any)) {
      return NextResponse.json({ error: "Unrecognized subject." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large — max 8 MB per page." }, { status: 413 });
    }
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type)) {
      return NextResponse.json({ error: "Use a JPG, PNG, or PDF page." }, { status: 415 });
    }

    const bytes  = Buffer.from(await file.arrayBuffer());
    const base64 = bytes.toString("base64");

    const system = studySegmentsSystemPrompt({ subject, className, syllabus, sourceLanguage, targetLanguage });
    const raw    = await callGeminiWithImage(
      system, "Prepare the study material from this textbook page.", base64, file.type as any,
    );
    const parsed = parseAiJson(raw);

    if (!isValidSegments(parsed.segments)) {
      return NextResponse.json({ error: "Could not understand this page. Try a clearer photo." }, { status: 502 });
    }

    const title = parsed.title || "Untitled";
    const grade = CLASS_TO_GRADE[className] || className;

    // Give every segment a stable id (the AI doesn't produce these).
    const segments = parsed.segments.map((s: any) => ({ ...s, id: nanoid(8) }));

    // Store the original textbook page image in GCS — students see it
    // alongside the generated segments while learning, same pattern as
    // admin-generated slide decks. Also what powers the textbook-page
    // preview in the "Available for your class" browse list later.
    let textbookImageRef: string | undefined;
    if (file.type !== "application/pdf") {
      textbookImageRef = `study-material-pages/${nanoid(10)}.${file.type === "image/png" ? "png" : "jpg"}`;
      try {
        await uploadToGCS(textbookImageRef, bytes, file.type);
      } catch {
        textbookImageRef = undefined; // GCS not configured — material still works, just without the page image
      }
    }

    // 1. Student's own personal copy.
    const material = await studyMaterialsStore.create({
      studentId,
      title, subject: subject as any,
      className, syllabus, sourceLanguage, targetLanguage,
      textbookImageRef,
      segments,
    });

    // 2. Auto-publish to the shared admin pool — no review step, by design.
    // Carries sourceStudyMaterialId + textbookImageRef forward so another
    // student "downloading" this later gets a real structured import
    // (see /api/student/study-materials/import), not just flattened text.
    try {
      await materialsStore.add({
        title, subject,
        description: `Contributed by a Class ${className} student`,
        boards: [syllabus], grades: [grade], languages: [targetLanguage],
        fileType: "text", source: "generated",
        sourceRef: "",
        content: segmentsToMarkdown(title, segments),
        materialKind: "revision-notes",
        sizeBytes: 0,
        published: true,
        addedBy: `student:${studentId}`,
        sourceStudyMaterialId: material.id,
        textbookImageRef,
      });
    } catch (e: any) {
      console.error("[/api/student/study-materials] auto-publish failed", e.message);
    }

    return NextResponse.json({ material }, { status: 201 });
  });
}

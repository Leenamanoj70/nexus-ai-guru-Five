import { NextResponse } from "next/server";
import { callGemini } from "@/lib/teacher-prompts";
import { parseAiJson } from "@/lib/safe-json";
import { slideDeckSystemPrompt } from "@/lib/content-generators";
import { isValidSlideDeck } from "@/lib/slide-schema";
import { buildPptxBuffer } from "@/lib/pptx-render";
import { uploadToGCS } from "@/lib/storage/gcs";
import { nanoid } from "nanoid";

// Always live — this hits Gemini and GCS on every call, never prerendered.
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/generate-slides
 * body: { topic, subject, grade, boardId, languageId }
 *
 * Generates a structured SlideDeck via Gemini, builds a real .pptx from
 * it (lib/pptx-render.ts — native vector shapes, no image generation),
 * and uploads the file to GCS. Returns the deck JSON (for an in-page
 * preview) plus the GCS object name (for the "Publish" step, which goes
 * through the existing /api/admin/materials route like every other
 * material type — this route only handles generation + storage).
 */
export async function POST(req: Request) {
  const body = await req.json();
  const { topic, subject = "Maths", grade = "8", boardId = "cbse", languageId = "english" } = body;

  if (!topic?.trim()) {
    return NextResponse.json({ error: "Missing 'topic'." }, { status: 400 });
  }

  try {
    const system = slideDeckSystemPrompt({ topic, subject, grade, boardId, languageId });
    const raw = await callGemini(system, `Design the slide deck now.`);
    const deck = parseAiJson(raw);

    if (!isValidSlideDeck(deck)) {
      return NextResponse.json({ error: "The AI returned an unexpected format. Please try again." }, { status: 502 });
    }

    const pptxBuffer = await buildPptxBuffer(deck);
    const objectName = `generated-slides/${nanoid(10)}.pptx`;
    await uploadToGCS(
      objectName,
      pptxBuffer,
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );

    return NextResponse.json({
      deck,
      gcsObjectName: objectName,
      sizeBytes: pptxBuffer.length,
    });
  } catch (err: any) {
    console.error("[/api/admin/generate-slides]", err.message);
    const message = err.message?.includes("GCS")
      ? "GCS isn't configured — set GCS_KEY_JSON and GCS_BUCKET to publish slide decks (see .env.example)."
      : "Could not generate the slide deck. Please try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

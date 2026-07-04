import { NextResponse } from "next/server";
import { callGemini, qaSystemPrompt } from "@/lib/teacher-prompts";

export async function POST(req: Request) {
  const { question, topic, grade, boardId, languageId } = await req.json();
  if (!question) {
    return NextResponse.json({ error: "Missing 'question'." }, { status: 400 });
  }

  try {
    const system = qaSystemPrompt({ topic, grade, boardId, languageId });
    const answer = await callGemini(system, question);
    return NextResponse.json({ answer: answer.trim() });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { answer: "Sorry, I couldn't hear that clearly — could you ask again?" },
      { status: 502 }
    );
  }
}

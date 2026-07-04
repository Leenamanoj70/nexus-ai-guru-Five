import { NextResponse } from "next/server";
import { studentsStore } from "@/lib/students-store";
import { hashPassword } from "@/lib/password";

// Always hit Firestore live — never statically prerendered at build time.
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/signup/student
 * Persists the student to Firestore (students-store) so the admin can
 * actually see them — this is the missing server-side counterpart to
 * lib/student-session.ts, which only ever wrote to the browser's
 * localStorage.
 */
export async function POST(req: Request) {
  const body = await req.json();
  const {
    name, email, phone, className, syllabus, schoolName,
    country, state, district, place, password, languageId = "english",
  } = body;

  const required = { name, email, phone, className, syllabus, schoolName, country, state, district, place, password };
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length > 0) {
    return NextResponse.json({ error: `Missing required fields: ${missing.join(", ")}` }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  try {
    const student = await studentsStore.create({
      name, email, phone, className, syllabus, schoolName,
      country, state, district, place, languageId,
      passwordHash: hashPassword(password),
    });

    const { passwordHash, ...safe } = student;
    return NextResponse.json({ student: safe }, { status: 201 });
  } catch (e: any) {
    // Only the specific "duplicate email" case from studentsStore.create()
    // is a genuine 409 Conflict. Anything else (Firestore misconfigured,
    // database not created, wrong project ID, network failure) is a server
    // problem, not something the student did wrong — surface it as a 500
    // with a clear message instead of leaking a raw gRPC/Firestore error
    // like "5 NOT_FOUND: ..." to the screen.
    if (e.message?.includes("already exists")) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    console.error("[/api/auth/signup/student]", e.message);
    const isFirestoreConfigIssue = e.message?.includes("NOT_FOUND") || e.message?.includes("Firestore");
    return NextResponse.json(
      {
        error: isFirestoreConfigIssue
          ? "The server's database isn't set up correctly yet. (Admin: check that Firestore's database has actually been created in the configured GCP project — see .env.example.)"
          : "Something went wrong creating your account. Please try again.",
      },
      { status: 500 },
    );
  }
}

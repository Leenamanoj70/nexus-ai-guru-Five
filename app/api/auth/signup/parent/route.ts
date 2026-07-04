import { NextResponse } from "next/server";
import { parentsStore } from "@/lib/parents-store";
import { hashPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/signup/parent
 * The missing counterpart to student signup — parents previously had no
 * way to create a real account at all.
 */
export async function POST(req: Request) {
  const body = await req.json();
  const { name, email, phone, password } = body;

  const required = { name, email, phone, password };
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length > 0) {
    return NextResponse.json({ error: `Missing required fields: ${missing.join(", ")}` }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  try {
    const parent = await parentsStore.create({ name, email, phone, passwordHash: hashPassword(password) });
    const { passwordHash, ...safe } = parent;
    return NextResponse.json({ parent: safe }, { status: 201 });
  } catch (e: any) {
    if (e.message?.includes("already exists")) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    console.error("[/api/auth/signup/parent]", e.message);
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

import { NextResponse } from "next/server";

/**
 * Wraps a Firestore-touching route handler so a database misconfiguration
 * (most commonly: Firestore's database was never actually created in the
 * configured GCP project — a real thing that happened during setup, see
 * conversation history) produces one clear, actionable error everywhere,
 * instead of either an unhandled 500 crash or a leaked raw gRPC error
 * like "5 NOT_FOUND: ..." shown directly to a student on screen.
 */
export async function withApiErrorHandling(
  routeName: string,
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await handler();
  } catch (e: any) {
    console.error(`[${routeName}]`, e?.message || e);
    const msg = e?.message || "";
    const isConfigIssue = msg.includes("NOT_FOUND") || msg.includes("Firestore") || msg.includes("PERMISSION_DENIED");
    return NextResponse.json(
      {
        error: isConfigIssue
          ? "The server's database isn't set up correctly yet. (Admin: check that Firestore's database has actually been created in the configured GCP project, and that GOOGLE_CLOUD_PROJECT_ID / GOOGLE_CLOUD_KEY_JSON are correct — see .env.example.)"
          : "Something went wrong. Please try again.",
      },
      { status: 500 },
    );
  }
}

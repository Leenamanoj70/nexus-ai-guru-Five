import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PREFIXES: Record<string, "parent" | "school" | "admin"> = {
  "/parent": "parent",
  "/school": "school",
  "/admin": "admin",
};

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const prefix = Object.keys(PROTECTED_PREFIXES).find((p) => pathname.startsWith(p));
  if (!prefix) return NextResponse.next();

  const session = req.cookies.get("gg_session");
  if (!session) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // TODO: verify a signed/real session instead of trusting the raw cookie.
  try {
    const parsed = JSON.parse(session.value);
    const requiredRole = PROTECTED_PREFIXES[prefix];
    if (parsed.role !== requiredRole && parsed.role !== "admin") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  } catch {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/parent/:path*", "/school/:path*", "/admin/:path*"],
};

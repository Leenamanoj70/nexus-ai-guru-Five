import { NextResponse } from "next/server";
import { studentsStore } from "@/lib/students-store";
import { parentsStore } from "@/lib/parents-store";
import { hashPassword } from "@/lib/password";
import { DEV_BYPASS_LOGIN } from "@/lib/dev-mode";
import { ROLE_HOME } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/dev-bypass
 * body: { role: "student" | "parent" | "admin" | "school" }
 *
 * ONE-CLICK, NO-CREDENTIALS entry to any portal — see lib/dev-mode.ts's
 * DEV_BYPASS_LOGIN docblock for the full safety reasoning. This route
 * itself refuses to run at all when that flag is false — flipping the
 * flag is the actual kill switch, not just hiding the buttons in the UI.
 *
 * Student/parent bypass creates or reuses a real, fixed test account
 * (test-student@nexusaiguru.test / test-parent@nexusaiguru.test) so
 * every feature works against genuine data, not a fake preview. Admin
 * bypass sets an admin session directly, same as env-var admin login —
 * there's no Firestore admin record to create. School bypass sets a
 * school session, but the School portal itself is still known-fake
 * demo data (hardcoded numbers, never built out) — this only gets you
 * past the door, it doesn't make what's behind it real.
 */
export async function POST(req: Request) {
  if (!DEV_BYPASS_LOGIN) {
    return NextResponse.json({ error: "Login bypass is turned off." }, { status: 403 });
  }

  const { role } = await req.json();
  const TEST_PASSWORD = "test-bypass-not-a-real-password";

  if (role === "student") {
    const email = "test-student@nexusaiguru.test";
    let student = await studentsStore.byEmail(email);
    if (!student) {
      student = await studentsStore.create({
        name: "Test Student", email, phone: "9999999999",
        className: "VIII", syllabus: "cbse",
        schoolName: "Test School", country: "India", state: "Kerala",
        district: "Thiruvananthapuram", place: "Thiruvananthapuram",
        languageId: "english", passwordHash: hashPassword(TEST_PASSWORD),
      });
    }
    await studentsStore.touchLastActive(student.id);

    const session = { userId: student.id, role: "student" as const, name: student.name };
    const res = NextResponse.json({
      ok: true, redirect: "/dashboard",
      student: { id: student.id, name: student.name, email: student.email,
        className: student.className, syllabus: student.syllabus, languageId: student.languageId,
        schoolName: student.schoolName, state: student.state, district: student.district, place: student.place },
    });
    res.cookies.set("gg_session", JSON.stringify(session), {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24,
    });
    return res;
  }

  if (role === "parent") {
    const email = "test-parent@nexusaiguru.test";
    let parent = await parentsStore.byEmail(email);
    if (!parent) {
      parent = await parentsStore.create({
        name: "Test Parent", email, phone: "9999999998",
        passwordHash: hashPassword(TEST_PASSWORD),
      });
    }
    await parentsStore.touchLastActive(parent.id);

    const session = { userId: parent.id, role: "parent" as const, name: parent.name };
    const res = NextResponse.json({ ok: true, redirect: ROLE_HOME.parent });
    res.cookies.set("gg_session", JSON.stringify(session), {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24,
    });
    return res;
  }

  if (role === "admin") {
    const session = { userId: "test-admin", role: "admin" as const, name: "Test Admin" };
    const res = NextResponse.json({ ok: true, redirect: ROLE_HOME.admin });
    res.cookies.set("gg_session", JSON.stringify(session), {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24,
    });
    return res;
  }

  if (role === "school") {
    const session = { userId: "test-school", role: "school" as const, name: "Test School" };
    const res = NextResponse.json({ ok: true, redirect: ROLE_HOME.school });
    res.cookies.set("gg_session", JSON.stringify(session), {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24,
    });
    return res;
  }

  return NextResponse.json({ error: "Invalid role." }, { status: 400 });
}

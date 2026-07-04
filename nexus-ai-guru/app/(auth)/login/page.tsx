"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";
import { studentSession } from "@/lib/student-session";
import { DEV_BYPASS_LOGIN } from "@/lib/dev-mode";

type Mode = "student" | "parent" | "admin";

export default function LoginPage() {
  const router  = useRouter();
  const [mode,     setMode]     = useState<Mode>("student");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);
  const [bypassLoading, setBypassLoading] = useState<string | null>(null);

  async function devBypass(role: "student" | "parent" | "admin" | "school") {
    setBypassLoading(role); setError("");
    try {
      const res = await fetch("/api/auth/dev-bypass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Bypass failed."); return; }
      if (role === "student" && data.student) {
        studentSession.save({
          name: data.student.name, email: data.student.email, phone: "",
          className: data.student.className, syllabus: data.student.syllabus,
          schoolName: data.student.schoolName, state: data.student.state,
          district: data.student.district, place: data.student.place,
          languageId: data.student.languageId,
        });
      }
      router.push(data.redirect);
    } catch {
      setError("Bypass failed.");
    } finally {
      setBypassLoading(null);
    }
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setError("");

    if (mode === "student" || mode === "admin" || mode === "parent") {
      if (!email.trim() || !password) { setError("Enter your email and password."); return; }

      setLoading(true);
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, email: email.trim(), password }),
        });
        const data = await res.json();
        if (!res.ok) { setError(data.error || "Login failed."); return; }

        // Student login also keeps the client-side session (used by the
        // classroom, materials, BYOK key, lesson history, etc.) in sync
        // with the server record that was just verified.
        if (mode === "student" && data.student) {
          studentSession.save({
            name:       data.student.name,
            email:      data.student.email,
            phone:      "",
            className:  data.student.className,
            syllabus:   data.student.syllabus,
            schoolName: data.student.schoolName,
            state:      data.student.state,
            district:   data.student.district,
            place:      data.student.place,
            languageId: data.student.languageId,
          });
        }

        router.push(data.redirect || (mode === "admin" ? "/admin/dashboard" : mode === "parent" ? "/parent/dashboard" : "/dashboard"));
      } catch {
        setError("Login failed. Please try again.");
      } finally {
        setLoading(false);
      }
    }
  }

  return (
    <Card>
      <div className="mb-1 font-display text-xl text-chalk">Log in</div>
      <p className="mb-4 text-sm text-chalkdim">Welcome back to Nexus Ai-Guru.</p>

      {DEV_BYPASS_LOGIN && (
        <div className="mb-5 rounded-xl border border-terracotta/40 bg-terracotta/10 p-3.5">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-terracotta">
            🧪 Testing mode — skip login
          </div>
          <div className="mb-2.5 grid grid-cols-2 gap-2">
            {(["student", "parent", "admin", "school"] as const).map(role => (
              <button key={role} type="button" onClick={() => devBypass(role)} disabled={bypassLoading !== null}
                className="rounded-lg border border-terracotta/40 bg-board2 px-3 py-2 text-xs capitalize text-chalk hover:bg-terracotta/10 disabled:opacity-50">
                {bypassLoading === role ? <Loader2 size={13} className="mx-auto animate-spin" /> : `Continue as ${role}`}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-chalkdim">
            No credentials needed. Remove this before marketing — see lib/dev-mode.ts.
          </p>
        </div>
      )}

      {/* Mode toggle */}
      <div className="mb-5 flex w-full gap-1 rounded-xl border border-board3 bg-board2 p-1">
        <button type="button" onClick={() => { setMode("student"); setError(""); }}
          className={`flex-1 rounded-lg py-2 font-mono text-[11px] transition-colors ${
            mode === "student" ? "bg-marigold text-board font-semibold" : "text-chalkdim hover:text-chalk"
          }`}>
          Student
        </button>
        <button type="button" onClick={() => { setMode("parent"); setError(""); }}
          className={`flex-1 rounded-lg py-2 font-mono text-[11px] transition-colors ${
            mode === "parent" ? "bg-marigold text-board font-semibold" : "text-chalkdim hover:text-chalk"
          }`}>
          Parent
        </button>
        <button type="button" onClick={() => { setMode("admin"); setError(""); }}
          className={`flex-1 rounded-lg py-2 font-mono text-[11px] transition-colors flex items-center justify-center gap-1 ${
            mode === "admin" ? "bg-marigold text-board font-semibold" : "text-chalkdim hover:text-chalk"
          }`}>
          <ShieldCheck size={11} /> Admin
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {(mode === "student" || mode === "admin" || mode === "parent") ? (
          <>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-chalkdim">
                Email
              </label>
              <input type="email" autoComplete="email"
                className="w-full rounded-lg border border-board3 bg-board px-3.5 py-2.5 text-sm text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold"
                placeholder={mode === "admin" ? "admin@nexusaiguru.in" : "you@example.com"}
                value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="font-mono text-[11px] uppercase tracking-wider text-chalkdim">Password</label>
                {mode !== "admin" && (
                  <Link href="/forgot-password" className="font-mono text-[11px] text-chalkdim hover:text-marigold">
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <input type={showPw ? "text" : "password"} autoComplete="current-password"
                  className="w-full rounded-lg border border-board3 bg-board px-3.5 py-2.5 pr-10 text-sm text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold"
                  placeholder="Your password"
                  value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-chalkdim hover:text-chalk">
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </>
        ) : null}

        {error && <div className="text-xs text-terracotta">{error}</div>}

        <button type="submit" disabled={loading}
          className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-marigold px-4 py-2.5 text-sm font-semibold text-board hover:bg-marigolddim disabled:opacity-50 transition-colors">
          {loading
            ? <><Loader2 size={14} className="animate-spin" /> Please wait…</>
            : "Log in"}
        </button>
      </form>

      {mode === "student" && (
        <p className="mt-5 text-center text-xs text-chalkdim">
          New here? <Link href="/signup/student" className="text-marigold">Create a student account</Link>
        </p>
      )}
      {mode === "parent" && (
        <p className="mt-5 text-center text-xs text-chalkdim">
          New here? <Link href="/signup/parent" className="text-marigold">Create a parent account</Link>
        </p>
      )}
      {mode === "admin" && (
        <p className="mt-5 text-center font-mono text-[10px] text-chalkdim">
          Admin credentials are set via ADMIN_EMAIL / ADMIN_PASSWORD environment variables.
        </p>
      )}
    </Card>
  );
}

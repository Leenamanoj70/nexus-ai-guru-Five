"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui";

type Mode = "email" | "phone";

export default function ForgotPasswordPage() {
  const [mode, setMode]   = useState<Mode>("email");
  const [value, setValue] = useState("");
  const [sent, setSent]   = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setError("");
    if (!value.trim()) { setError("This field is required."); return; }

    setSubmitting(true);
    try {
      // TODO: replace with real endpoints —
      //   email mode (students): POST /api/auth/forgot-password { email } → reset link
      //   phone mode (parent/school): POST /api/auth/send-otp { phone } → OTP, then /verify-otp
      await new Promise(res => setTimeout(res, 500));
      setSent(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <div className="mb-1 font-display text-xl text-chalk">Reset access</div>
      <p className="mb-4 text-sm text-chalkdim">
        {mode === "email"
          ? "Students sign in with a password — enter your email and we'll send a reset link."
          : "Parents and schools sign in with phone OTP — enter your number and we'll send a fresh code."}
      </p>

      {/* Mode toggle */}
      <div className="mb-4 flex w-fit gap-1 rounded-full border border-board3 bg-board2 p-1">
        <button type="button" onClick={() => { setMode("email"); setSent(false); setValue(""); }}
          className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] transition-colors ${
            mode === "email" ? "bg-marigold text-board font-semibold" : "text-chalkdim hover:text-chalk"
          }`}>
          Student (email)
        </button>
        <button type="button" onClick={() => { setMode("phone"); setSent(false); setValue(""); }}
          className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] transition-colors ${
            mode === "phone" ? "bg-marigold text-board font-semibold" : "text-chalkdim hover:text-chalk"
          }`}>
          Parent / School (phone)
        </button>
      </div>

      {sent ? (
        <div className="rounded-lg border border-board3 bg-board px-4 py-3 text-sm text-chalk">
          {mode === "email"
            ? <>A password reset link has been sent to <b>{value}</b>. Check your inbox.</>
            : <>A verification code has been sent to <b>{value}</b>.</>}
          {mode === "phone" && (
            <div className="mt-3">
              <Link href="/verify-otp" className="text-marigold font-mono text-xs">Enter code →</Link>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type={mode === "email" ? "email" : "tel"}
            className="rounded-lg border border-board3 bg-board px-3.5 py-2.5 text-sm text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold"
            placeholder={mode === "email" ? "you@example.com" : "Phone number"}
            value={value}
            onChange={e => setValue(e.target.value)}
          />
          {error && <div className="text-xs text-terracotta">{error}</div>}
          <button type="submit" disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-marigold px-4 py-2.5 text-sm font-semibold text-board hover:bg-marigolddim disabled:opacity-50 transition-colors">
            {submitting
              ? <><Loader2 size={14} className="animate-spin" /> Sending…</>
              : mode === "email" ? "Send reset link" : "Send OTP"}
          </button>
        </form>
      )}

      <p className="mt-4 text-center text-xs text-chalkdim">
        <Link href="/login" className="text-marigold">← Back to log in</Link>
      </p>
    </Card>
  );
}

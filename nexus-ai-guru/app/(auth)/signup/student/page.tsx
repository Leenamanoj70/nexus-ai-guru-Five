"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { SKIP_VERIFICATION } from "@/lib/dev-mode";
import { studentSession } from "@/lib/student-session";

const CLASSES  = ["V","VI","VII","VIII","IX","X","XI","XII"];
const SYLLABI  = [
  { id: "cbse",   label: "CBSE" },
  { id: "kerala", label: "Kerala State" },
];
const COUNTRIES = ["India"];   // TODO: expand if you support students outside India
const INDIA_STATES = [
  "Kerala","Tamil Nadu","Karnataka","Andhra Pradesh","Telangana","Maharashtra",
  "Delhi","Gujarat","Rajasthan","Uttar Pradesh","West Bengal","Other",
];

interface FormState {
  name: string; email: string; phone: string;
  className: string; syllabus: string; schoolName: string;
  country: string; state: string; district: string; place: string;
  password: string; confirmPassword: string;
}

const EMPTY: FormState = {
  name: "", email: "", phone: "",
  className: "", syllabus: "", schoolName: "",
  country: "India", state: "", district: "", place: "",
  password: "", confirmPassword: "",
};

function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-chalkdim">
      {children}{required && <span className="text-terracotta ml-0.5">*</span>}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-board3 bg-board px-3.5 py-2.5 text-sm text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold transition-colors";

export default function StudentSignupPage() {
  const router = useRouter();
  const [form, setForm]   = useState<FormState>(EMPTY);
  const [showPw, setShowPw]   = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [errors, setErrors]   = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  function update<K extends keyof FormState>(key: K, value: string) {
    setForm(f => ({ ...f, [key]: value }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: undefined }));
  }

  function validate(): boolean {
    const e: Partial<Record<keyof FormState, string>> = {};

    if (!form.name.trim())        e.name = "Required";
    if (!form.email.trim())       e.email = "Required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Enter a valid email";
    if (!form.phone.trim())       e.phone = "Required";
    else if (!/^\d{10}$/.test(form.phone.replace(/\D/g, ""))) e.phone = "Enter a 10-digit number";
    if (!form.className)          e.className = "Required";
    if (!form.syllabus)           e.syllabus = "Required";
    if (!form.schoolName.trim())  e.schoolName = "Required";
    if (!form.country)            e.country = "Required";
    if (!form.state)              e.state = "Required";
    if (!form.district.trim())    e.district = "Required";
    if (!form.place.trim())       e.place = "Required";

    if (!form.password)                       e.password = "Required";
    else if (form.password.length < 8)        e.password = "At least 8 characters";
    if (!form.confirmPassword)                e.confirmPassword = "Required";
    else if (form.password !== form.confirmPassword) e.confirmPassword = "Passwords don't match";

    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setSubmitError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      // Real signup: hashes the password server-side and creates the
      // Firestore record the admin dashboard reads from.
      // NOTE: per India's DPDP Act, a real launch should hold the account
      // inactive until a parent/guardian completes /parent/consent for
      // this child — the API route currently activates immediately,
      // matching the dev-stage "free entry" approach in lib/dev-mode.ts.
      const res = await fetch("/api/auth/signup/student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name, email: form.email, phone: form.phone,
          className: form.className, syllabus: form.syllabus, schoolName: form.schoolName,
          country: form.country, state: form.state, district: form.district, place: form.place,
          password: form.password, languageId: "english",
        }),
      });
      const data = await res.json();
      if (!res.ok) { setSubmitError(data.error || "Signup failed."); setSubmitting(false); return; }

      if (SKIP_VERIFICATION) {
        // Dev-stage free entry — see lib/dev-mode.ts to re-enable OTP for launch.
        // Save the profile into the client session too, so the classroom,
        // materials, and BYOK settings work immediately without a second login.
        studentSession.save({
          name:       form.name,
          email:      form.email,
          phone:      form.phone,
          className:  form.className,
          syllabus:   form.syllabus,
          schoolName: form.schoolName,
          state:      form.state,
          district:   form.district,
          place:      form.place,
          languageId: "english", // student can change this on the profile page
        });
        router.push("/dashboard");
      } else {
        router.push("/verify-otp?next=/dashboard");
      }
    } catch {
      setSubmitError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="max-w-lg">
      <div className="mb-1 font-display text-xl text-chalk">Student sign up</div>
      <p className="mb-5 text-sm text-chalkdim">
        Create your Nexus Ai-Guru account to start learning in your own language.
      </p>

      <form onSubmit={handleSubmit} noValidate>

        {/* ── Identity ── */}
        <div className="mb-4">
          <FieldLabel required>Full name</FieldLabel>
          <input className={inputCls} placeholder="e.g. Anjali Nair"
            value={form.name} onChange={e => update("name", e.target.value)} />
          {errors.name && <div className="mt-1 text-xs text-terracotta">{errors.name}</div>}
        </div>

        <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Email ID</FieldLabel>
            <input type="email" className={inputCls} placeholder="you@example.com"
              value={form.email} onChange={e => update("email", e.target.value)} />
            {errors.email && <div className="mt-1 text-xs text-terracotta">{errors.email}</div>}
          </div>
          <div>
            <FieldLabel required>Phone number</FieldLabel>
            <input type="tel" className={inputCls} placeholder="10-digit mobile number"
              value={form.phone} onChange={e => update("phone", e.target.value)} />
            {errors.phone && <div className="mt-1 text-xs text-terracotta">{errors.phone}</div>}
          </div>
        </div>

        {/* ── Academic ── */}
        <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Class</FieldLabel>
            <select className={inputCls} value={form.className}
              onChange={e => update("className", e.target.value)}>
              <option value="">Select class</option>
              {CLASSES.map(c => <option key={c} value={c}>Class {c}</option>)}
            </select>
            {errors.className && <div className="mt-1 text-xs text-terracotta">{errors.className}</div>}
          </div>
          <div>
            <FieldLabel required>Syllabus</FieldLabel>
            <select className={inputCls} value={form.syllabus}
              onChange={e => update("syllabus", e.target.value)}>
              <option value="">Select syllabus</option>
              {SYLLABI.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            {errors.syllabus && <div className="mt-1 text-xs text-terracotta">{errors.syllabus}</div>}
          </div>
        </div>

        <div className="mb-4">
          <FieldLabel required>Name of school</FieldLabel>
          <input className={inputCls} placeholder="e.g. St. Mary's HSS"
            value={form.schoolName} onChange={e => update("schoolName", e.target.value)} />
          {errors.schoolName && <div className="mt-1 text-xs text-terracotta">{errors.schoolName}</div>}
        </div>

        {/* ── Location ── */}
        <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Country</FieldLabel>
            <select className={inputCls} value={form.country}
              onChange={e => update("country", e.target.value)}>
              {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <FieldLabel required>State</FieldLabel>
            <select className={inputCls} value={form.state}
              onChange={e => update("state", e.target.value)}>
              <option value="">Select state</option>
              {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {errors.state && <div className="mt-1 text-xs text-terracotta">{errors.state}</div>}
          </div>
        </div>

        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>District</FieldLabel>
            <input className={inputCls} placeholder="e.g. Ernakulam"
              value={form.district} onChange={e => update("district", e.target.value)} />
            {errors.district && <div className="mt-1 text-xs text-terracotta">{errors.district}</div>}
          </div>
          <div>
            <FieldLabel required>Place</FieldLabel>
            <input className={inputCls} placeholder="e.g. Aluva"
              value={form.place} onChange={e => update("place", e.target.value)} />
            {errors.place && <div className="mt-1 text-xs text-terracotta">{errors.place}</div>}
          </div>
        </div>

        {/* ── Password ── */}
        <div className="mb-4">
          <FieldLabel required>Password</FieldLabel>
          <div className="relative">
            <input type={showPw ? "text" : "password"} className={inputCls + " pr-10"}
              placeholder="At least 8 characters"
              value={form.password} onChange={e => update("password", e.target.value)} />
            <button type="button" onClick={() => setShowPw(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-chalkdim hover:text-chalk">
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {errors.password && <div className="mt-1 text-xs text-terracotta">{errors.password}</div>}
        </div>

        <div className="mb-2">
          <FieldLabel required>Confirm password</FieldLabel>
          <div className="relative">
            <input type={showPw2 ? "text" : "password"} className={inputCls + " pr-10"}
              placeholder="Re-enter your password"
              value={form.confirmPassword} onChange={e => update("confirmPassword", e.target.value)} />
            <button type="button" onClick={() => setShowPw2(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-chalkdim hover:text-chalk">
              {showPw2 ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {errors.confirmPassword && <div className="mt-1 text-xs text-terracotta">{errors.confirmPassword}</div>}
        </div>

        <div className="mb-5 text-right">
          <Link href="/forgot-password" className="font-mono text-[11px] text-chalkdim hover:text-marigold">
            Forgot password?
          </Link>
        </div>

        {submitError && <div className="mb-4 text-sm text-terracotta">{submitError}</div>}

        <button type="submit" disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-marigold px-4 py-2.5 text-sm font-semibold text-board hover:bg-marigolddim disabled:opacity-50 transition-colors">
          {submitting ? <><Loader2 size={14} className="animate-spin" /> Creating account…</> : "Create account"}
        </button>

        <p className="mt-4 text-center text-xs text-chalkdim">
          Already have an account? <Link href="/login" className="text-marigold">Log in</Link>
        </p>
      </form>
    </Card>
  );
}

"use client";
/**
 * Setup checklist shown on the student dashboard, above "Start today's
 * lesson" — three one-time setup steps that make the app work better,
 * not steps required to use it at all.
 *
 * DELIBERATE DESIGN CHOICE: none of these three items block "Start
 * today's lesson". The classroom already works out of the box via the
 * server's own Gemini key (lib/teacher-prompts.ts) — that's the whole
 * point of the free-entry, graceful-fallback approach used throughout
 * this app (see lib/dev-mode.ts, the BYOK/offline fallback in
 * app/(student)/classroom/page.tsx). Hard-blocking lessons behind setup
 * would contradict that and make the first-time experience worse, not
 * better. So this checklist nudges — it doesn't gate.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Key, HardDrive, BookOpen, CheckCircle2, ArrowRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { studentKey } from "@/lib/student-key";
import { offlineAI, type OfflineStatus } from "@/lib/offline-ai";

export function SetupChecklist() {
  const [hasKey, setHasKey] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState<OfflineStatus>("not-downloaded");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setHasKey(studentKey.hasKey());
    setOfflineStatus(offlineAI.getStatus());
    setDismissed(localStorage.getItem("gg_setup_dismissed") === "1");
  }, []);

  const keyDone      = hasKey;
  const offlineDone  = offlineStatus === "ready";
  const allDone      = keyDone && offlineDone; // "Download Syllabus" has no persistent "done" state — it's a reference, not a one-time setup

  if (dismissed) return null;

  function dismiss() {
    localStorage.setItem("gg_setup_dismissed", "1");
    setDismissed(true);
  }

  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <div className="font-display text-base text-chalk">Get set up</div>
        {allDone && (
          <button onClick={dismiss} className="font-mono text-[10px] text-chalkdim hover:text-chalk">
            Hide this ✕
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">

        {/* 1. Gemini BYOK key */}
        <Link href="/profile">
          <Card className={`h-full py-3.5 transition-colors ${keyDone ? "border-marigold/40" : "hover:border-marigold/60"}`}>
            <div className="flex items-start gap-2.5">
              {keyDone ? <CheckCircle2 size={16} className="text-marigold shrink-0 mt-0.5" /> : <Key size={16} className="text-chalkdim shrink-0 mt-0.5" />}
              <div className="min-w-0">
                <div className="text-sm text-chalk font-medium">Gemini API key</div>
                <div className="mt-0.5 text-xs text-chalkdim leading-snug">
                  {keyDone ? "Connected — 1,500 free lessons/day" : "Free, no card needed — 2 min setup"}
                </div>
              </div>
            </div>
            {!keyDone && (
              <div className="mt-2.5 flex items-center gap-1 font-mono text-[10px] text-marigold">
                Set up my free key <ArrowRight size={10} />
              </div>
            )}
          </Card>
        </Link>

        {/* 2. Download Local Brain (offline Gemma 4 E2B) */}
        <Link href="/profile">
          <Card className={`h-full py-3.5 transition-colors ${offlineDone ? "border-marigold/40" : "hover:border-marigold/60"}`}>
            <div className="flex items-start gap-2.5">
              {offlineDone
                ? <CheckCircle2 size={16} className="text-marigold shrink-0 mt-0.5" />
                : offlineStatus === "downloading"
                ? <Loader2 size={16} className="text-marigold shrink-0 mt-0.5 animate-spin" />
                : <HardDrive size={16} className="text-chalkdim shrink-0 mt-0.5" />}
              <div className="min-w-0">
                <div className="text-sm text-chalk font-medium">Local Brain</div>
                <div className="mt-0.5 text-xs text-chalkdim leading-snug">
                  {offlineDone
                    ? "Ready — works with no internet"
                    : offlineStatus === "downloading"
                    ? "Downloading…"
                    : "Backup AI for when you're offline"}
                </div>
              </div>
            </div>
            {!offlineDone && offlineStatus !== "downloading" && (
              <div className="mt-2.5 flex items-center gap-1 font-mono text-[10px] text-marigold">
                Download Local Brain <ArrowRight size={10} />
              </div>
            )}
          </Card>
        </Link>

        {/* 3. Download Syllabus */}
        <Link href="/materials/textbooks">
          <Card className="h-full py-3.5 hover:border-marigold/60 transition-colors">
            <div className="flex items-start gap-2.5">
              <BookOpen size={16} className="text-chalkdim shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm text-chalk font-medium">Download Syllabus</div>
                <div className="mt-0.5 text-xs text-chalkdim leading-snug">
                  CBSE, Kerala, Tamil Nadu, Karnataka textbooks
                </div>
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-1 font-mono text-[10px] text-marigold">
              Browse official textbooks <ArrowRight size={10} />
            </div>
          </Card>
        </Link>

      </div>
    </div>
  );
}

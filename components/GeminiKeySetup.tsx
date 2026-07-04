"use client";
/**
 * GeminiKeySetup
 *
 * Guides the student through getting a free Gemini API key from Google AI Studio.
 * UX flow:
 *  1. Student clicks "Get my free key"
 *  2. AI Studio opens in a new tab
 *  3. This component shows a "waiting" animation
 *  4. When student switches back to our tab:
 *       → we auto-read clipboard
 *       → if it matches a valid Gemini key → auto-fill + save (no paste needed)
 *       → if not (e.g. they copied something else) → show manual paste input
 *
 * Cross-origin note: We can't auto-close Google's tab (browser security).
 * We try `externalTab.close()` — it silently fails, which is fine.
 */
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Key, CheckCircle, XCircle, Loader2, Eye, EyeOff, Trash2, Copy } from "lucide-react";
import { studentKey, isValidGeminiKey } from "@/lib/student-key";

const AI_STUDIO_URL = "https://aistudio.google.com/app/apikey";

type Phase =
  | "idle"        // has no key yet, showing the "get key" button
  | "waiting"     // opened AI Studio, waiting for user to switch back
  | "detected"    // valid key auto-detected from clipboard
  | "manual"      // clipboard read failed / key didn't match — show text input
  | "saved";      // key is stored and confirmed

export function GeminiKeySetup({ onKeySaved }: { onKeySaved?: (key: string) => void }) {
  const [phase,    setPhase]    = useState<Phase>(studentKey.hasKey() ? "saved" : "idle");
  const [input,    setInput]    = useState("");
  const [showKey,  setShowKey]  = useState(false);
  const [error,    setError]    = useState("");
  const [masked,   setMasked]   = useState(studentKey.masked() || "");
  const extTabRef = useRef<Window | null>(null);

  // On component mount, register the focus listener if we're in "waiting" phase.
  // Stored in a ref so the listener isn't recreated on every render.
  const waitingRef = useRef(false);

  useEffect(() => {
    if (phase !== "waiting") return;
    waitingRef.current = true;

    async function onFocus() {
      if (!waitingRef.current) return;
      waitingRef.current = false;

      // Try to close the external tab — silently fails if cross-origin (expected)
      try { extTabRef.current?.close(); } catch { /* fine */ }

      // Try to read clipboard
      try {
        const text = (await navigator.clipboard.readText()).trim();
        if (isValidGeminiKey(text)) {
          setInput(text);
          setPhase("detected");
          return;
        }
      } catch {
        // Clipboard permission denied — fall through to manual
      }
      setPhase("manual");
    }

    window.addEventListener("focus", onFocus, { once: true });
    return () => window.removeEventListener("focus", onFocus);
  }, [phase]);

  function openAIStudio() {
    setError("");
    setPhase("waiting");
    extTabRef.current = window.open(AI_STUDIO_URL, "_blank") || null;
  }

  function confirmDetected() {
    if (saveKey(input)) return;
    setPhase("manual"); // shouldn't happen but fallback
  }

  function saveKey(key: string): boolean {
    const k = key.trim();
    if (!isValidGeminiKey(k)) {
      setError("That doesn't look like a valid Gemini key. It should start with 'AIza' and be 39 characters.");
      return false;
    }
    studentKey.save(k);
    setMasked(studentKey.masked() || "");
    setPhase("saved");
    setInput("");
    setError("");
    onKeySaved?.(k);
    return true;
  }

  function removeKey() {
    studentKey.clear();
    setMasked("");
    setPhase("idle");
    setInput("");
    setError("");
  }

  function retryWait() {
    setInput("");
    setError("");
    openAIStudio();
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="rounded-xl border border-board3 bg-board2 p-5">
      <div className="mb-3 flex items-center gap-2">
        <Key size={16} className="text-marigold" />
        <div className="font-display text-base text-chalk">Your Gemini AI key</div>
        {phase === "saved" && <CheckCircle size={14} className="text-marigold ml-auto" />}
      </div>

      {/* ── IDLE: no key yet ── */}
      {phase === "idle" && (
        <div>
          <p className="mb-4 text-sm text-chalkdim leading-relaxed">
            Get a <b className="text-chalk">free Gemini API key</b> from Google AI Studio.
            Google gives you <b className="text-chalk">1,500 free lessons per day</b> — more than
            enough for any student. Your key stays on this device only — we never see it.
          </p>
          <div className="mb-4 rounded-lg border border-board3 bg-board p-3 text-xs text-chalkdim">
            <b className="text-chalk">How it works:</b>
            <ol className="mt-2 list-decimal pl-4 space-y-1">
              <li>Click below → Google AI Studio opens</li>
              <li>Click <b className="text-chalk">"Create API key"</b> → copy it</li>
              <li>Switch back to this tab → we detect it automatically ✓</li>
            </ol>
          </div>
          <button onClick={openAIStudio}
            className="inline-flex items-center gap-2 rounded-lg bg-marigold px-4 py-2.5 text-sm font-semibold text-board hover:bg-marigolddim transition-colors">
            <ExternalLink size={14} /> Get my free Gemini key
          </button>
          <div className="mt-3">
            <button onClick={() => setPhase("manual")}
              className="text-xs text-chalkdim hover:text-chalk underline">
              I already have a key — paste it manually
            </button>
          </div>
        </div>
      )}

      {/* ── WAITING: AI Studio opened, watching clipboard ── */}
      {phase === "waiting" && (
        <div className="text-center py-4">
          <div className="mb-3 flex justify-center">
            <Loader2 size={28} className="animate-spin text-marigold" />
          </div>
          <p className="text-sm text-chalk font-medium mb-1">AI Studio is open in another tab</p>
          <p className="text-xs text-chalkdim mb-4">
            Click <b className="text-chalk">"Create API key"</b> on that page, copy your key,
            then switch back here — we'll fill it in for you automatically.
          </p>
          <button onClick={() => setPhase("manual")}
            className="text-xs text-chalkdim hover:text-chalk underline">
            Skip — I'll paste it manually
          </button>
        </div>
      )}

      {/* ── DETECTED: clipboard had a valid key ── */}
      {phase === "detected" && (
        <div>
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-marigold/40 bg-marigold/10 px-3 py-2.5">
            <CheckCircle size={16} className="text-marigold shrink-0" />
            <div>
              <div className="text-sm font-medium text-chalk">Key detected from clipboard!</div>
              <div className="font-mono text-[11px] text-chalkdim mt-0.5">
                {input.slice(0, 6)}{"•".repeat(input.length - 10)}{input.slice(-4)}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={confirmDetected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-marigold px-4 py-2 text-sm font-semibold text-board hover:bg-marigolddim transition-colors">
              <CheckCircle size={14} /> Save this key
            </button>
            <button onClick={retryWait}
              className="rounded-lg border border-board3 px-3 py-2 text-xs text-chalkdim hover:text-chalk transition-colors">
              Get a different key
            </button>
          </div>
        </div>
      )}

      {/* ── MANUAL: paste box ── */}
      {phase === "manual" && (
        <div>
          <p className="mb-3 text-sm text-chalkdim">
            Paste your Gemini key below. It starts with <code className="text-marigold">AIza</code>.
          </p>
          <div className="relative mb-3">
            <input
              type={showKey ? "text" : "password"}
              className="w-full rounded-lg border border-board3 bg-board px-3.5 py-2.5 pr-10 font-mono text-sm text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold"
              placeholder="AIza••••••••••••••••••••••••••••••••••••"
              value={input}
              onChange={e => { setInput(e.target.value); setError(""); }}
              onKeyDown={e => e.key === "Enter" && saveKey(input)}
              autoFocus
            />
            <button type="button" onClick={() => setShowKey(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-chalkdim hover:text-chalk">
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {error && <div className="mb-3 text-xs text-terracotta">{error}</div>}
          <div className="flex gap-2">
            <button onClick={() => saveKey(input)} disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-marigold px-4 py-2 text-sm font-semibold text-board hover:bg-marigolddim disabled:opacity-50 transition-colors">
              <Key size={14} /> Save key
            </button>
            <button onClick={retryWait}
              className="inline-flex items-center gap-1.5 rounded-lg border border-board3 px-3 py-2 text-xs text-chalkdim hover:text-chalk transition-colors">
              <ExternalLink size={12} /> Open AI Studio again
            </button>
          </div>
        </div>
      )}

      {/* ── SAVED: key is stored ── */}
      {phase === "saved" && (
        <div>
          <div className="mb-3 rounded-lg border border-marigold/30 bg-marigold/5 px-3 py-2.5">
            <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-chalkdim">Active key</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono text-sm text-chalk">{masked}</code>
              <button onClick={() => setShowKey(v => !v)}
                className="text-chalkdim hover:text-chalk shrink-0">
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            {showKey && (
              <div className="mt-1 font-mono text-[11px] text-chalkdim break-all">
                {studentKey.get()}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between">
            <div className="text-xs text-chalkdim">
              ✓ Your lessons use your own free key — no server cost.
            </div>
            <button onClick={removeKey}
              className="inline-flex items-center gap-1 rounded-lg border border-terracotta/30 px-3 py-1.5 text-xs text-terracotta hover:bg-terracotta/10 transition-colors">
              <Trash2 size={12} /> Remove
            </button>
          </div>
          <button onClick={retryWait} className="mt-2 text-xs text-chalkdim hover:text-chalk underline">
            Replace with a different key
          </button>
        </div>
      )}
    </div>
  );
}

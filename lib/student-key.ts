/**
 * Student BYOK (Bring Your Own Key) — Gemini key management.
 *
 * WHY BYOK:
 *  Google AI Studio gives every free account 1,500 Gemini Flash requests/day.
 *  A school student doing 5-10 lessons/day uses <1% of that quota.
 *  Storing the key here (localStorage, never sent to our server) means:
 *    • Zero AI cost to the app operator for BYOK students
 *    • Student keeps full control of their own key
 *    • Works even if the server's GEMINI_API_KEY quota runs out
 *
 * SECURITY:
 *  The key lives only in the student's browser localStorage.
 *  It is never transmitted to Nexus Ai-Guru's servers.
 *  All AI calls using a BYOK key go directly from the student's browser
 *  to Google's API — Nexus Ai-Guru's server is not in the loop at all.
 *
 * PRODUCTION NOTE:
 *  For truly offline use (no internet at all), see lib/offline-ai.ts which
 *  uses a locally downloaded model via Transformers.js / wllama.
 */

const KEY_STORAGE  = "gg_student_gemini_key";
const MODEL        = "gemini-2.5-flash";

/** Gemini API keys always start with "AIza" and are 39 chars */
export function isValidGeminiKey(key: string): boolean {
  return /^AIza[A-Za-z0-9_\-]{35}$/.test(key.trim());
}

export const studentKey = {
  save(key: string) {
    if (typeof window === "undefined") return false;
    if (!isValidGeminiKey(key)) return false;
    localStorage.setItem(KEY_STORAGE, key.trim());
    return true;
  },

  get(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(KEY_STORAGE) || null;
  },

  clear() {
    if (typeof window === "undefined") return;
    localStorage.removeItem(KEY_STORAGE);
  },

  /** Returns a masked version for display, e.g. "AIza••••••••••••••••••••••••••••••••BcDe" */
  masked(): string | null {
    const k = studentKey.get();
    if (!k) return null;
    return k.slice(0, 6) + "•".repeat(k.length - 10) + k.slice(-4);
  },

  hasKey(): boolean {
    return !!studentKey.get();
  },
};

// ── Client-side Gemini calls (text) ─────────────────────────────────────────

export async function callGeminiClient(
  system: string,
  userContent: string,
  apiKey: string,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: userContent }] }],
      generationConfig: { maxOutputTokens: 1536, temperature: 0.4 },
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gemini error ${res.status}`);
  }
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p.text || "").join("\n");
  if (!text) throw new Error("Empty response from Gemini.");
  return text;
}

// ── Client-side Gemini calls (vision — image or PDF) ─────────────────────────

export async function callGeminiClientVision(
  system: string,
  textPrompt: string,
  imageBase64: string,
  mimeType: string,
  apiKey: string,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const mediaBlock = mimeType === "application/pdf"
    ? { inline_data: { mime_type: mimeType, data: imageBase64 } }
    : { inline_data: { mime_type: mimeType, data: imageBase64 } };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [mediaBlock, { text: textPrompt }] }],
      generationConfig: { maxOutputTokens: 1536, temperature: 0.4 },
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gemini vision error ${res.status}`);
  }
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p.text || "").join("\n");
  if (!text) throw new Error("Empty response from Gemini.");
  return text;
}

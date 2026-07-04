/**
 * Offline / on-device AI — Gemma 4 E2B via wllama (llama.cpp compiled to WASM).
 *
 * MODEL: manojbillionaire123/gemma-4-E2B-it-GGUF (Q4_K_M quant, ~3.1 GB)
 *   Hosted on the project owner's HuggingFace account.
 *   2.3B effective params, 128K context, natively multilingual (140+ languages
 *   including Malayalam), Apache 2.0 licence.
 *
 * ROLE IN THE APP: FALLBACK, not primary.
 *   Gemini (server key or student BYOK) is the default — it's faster, higher
 *   quality, and needs no download. This offline model only activates when:
 *     (a) the primary Gemini call fails (e.g. no internet), AND
 *     (b) the student already downloaded this model while they had Wi-Fi.
 *   See app/(student)/classroom/page.tsx for the automatic fallback logic.
 *
 * WHY 3.1 GB, NOT ~1 GB:
 *   Gemma 4 E2B uses Per-Layer Embeddings (PLE) — large embedding tables that
 *   are memory-mapped rather than loaded into active RAM, keeping the model's
 *   "effective" active-parameter footprint small (2.3B) even though the GGUF
 *   file on disk is larger. RAM usage during inference is lower than the file
 *   size suggests, but the one-time download is still substantial — hence the
 *   strong Wi-Fi warning in the Settings UI before triggering download().
 *
 * BROWSER SUPPORT:
 *   WebGPU (Chrome on decent Android/desktop) — 8-15 tokens/sec, fast enough
 *   to feel usable. WASM CPU fallback (older phones, Safari, Firefox without
 *   WebGPU) — 2-5 tokens/sec, slow but functional for short answers.
 *   wllama auto-detects and picks the best available backend.
 */

import { Wllama, type AssetsPathConfig } from "@wllama/wllama/esm/index.js";
import type {
  ChatCompletionMessage,
  ChatCompletionResponse,
} from "@wllama/wllama/esm/types/oai-compat";

export type OfflineStatus = "not-downloaded" | "downloading" | "ready" | "error";

const STATUS_KEY = "gg_offline_model_status";
const HF_REPO    = "manojbillionaire123/gemma-4-E2B-it-GGUF";
const HF_FILE    = "gemma-4-E2B-it-Q4_K_M.gguf";   // ~3.11 GB — best size/quality balance

// wllama's WASM binaries, served from jsDelivr so no files need to be copied
// into /public. `default` is required by AssetsPathConfig as the fallback
// path; the thread-specific keys let wllama pick single vs multi-thread
// automatically based on the browser's SharedArrayBuffer support.
const CONFIG_PATHS: AssetsPathConfig = {
  default: "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/esm/single-thread/wllama.wasm",
  "single-thread/wllama.wasm": "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/esm/single-thread/wllama.wasm",
  "multi-thread/wllama.wasm":  "https://cdn.jsdelivr.net/npm/@wllama/wllama@3.5.1/esm/multi-thread/wllama.wasm",
};

// Singleton — the model, once loaded, stays resident for the rest of the
// browser session so repeated lessons don't reload 3 GB each time.
let wllamaInstance: Wllama | null = null;
let loadPromise: Promise<Wllama> | null = null;

export const offlineAI = {
  getStatus(): OfflineStatus {
    if (typeof window === "undefined") return "not-downloaded";
    return (localStorage.getItem(STATUS_KEY) as OfflineStatus) || "not-downloaded";
  },

  /**
   * Downloads and initializes the model. Safe to call multiple times —
   * subsequent calls reuse the in-flight or completed load.
   */
  async download(onProgress?: (pct: number) => void): Promise<void> {
    if (wllamaInstance) { onProgress?.(100); return; }
    if (loadPromise)    { await loadPromise; onProgress?.(100); return; }

    localStorage.setItem(STATUS_KEY, "downloading");

    loadPromise = (async () => {
      const wllama = new Wllama(CONFIG_PATHS);
      await wllama.loadModelFromHF(
        { repo: HF_REPO, file: HF_FILE },
        {
          progressCallback: ({ loaded, total }) => {
            if (total > 0) onProgress?.(Math.round((loaded / total) * 100));
          },
          // Small context = faster load + lower RAM. Lessons/Q&A don't need
          // 128K tokens — a few thousand is plenty and keeps this usable on
          // 3 GB RAM phones.
          n_ctx: 4096,
        },
      );
      return wllama;
    })();

    try {
      wllamaInstance = await loadPromise;
      localStorage.setItem(STATUS_KEY, "ready");
    } catch (e) {
      localStorage.setItem(STATUS_KEY, "error");
      loadPromise = null;
      throw e;
    }
  },

  /**
   * Generates a response for the given system + user prompt.
   * Throws if the model hasn't been downloaded yet — callers should check
   * getStatus() === "ready" before calling this (the classroom page does).
   */
  async generate(system: string, userContent: string): Promise<string> {
    if (!wllamaInstance) {
      if (offlineAI.getStatus() === "ready") {
        // Was downloaded in a previous session — browser cache should still
        // have it, so re-initialize without re-downloading from the network.
        await offlineAI.download();
      } else {
        throw new Error("Offline model not downloaded yet. Go to Settings → AI source → Offline fallback.");
      }
    }

    const messages: ChatCompletionMessage[] = [
      { role: "system", content: system },
      { role: "user", content: userContent },
    ];

    const result = (await wllamaInstance!.createChatCompletion({
      messages,
      max_tokens: 700,
      // Google's recommended sampling config for Gemma 4
      temperature: 1.0,
      top_p: 0.95,
      top_k: 64,
    } as any)) as ChatCompletionResponse;

    return result?.choices?.[0]?.message?.content ?? "";
  },

  /** Frees the loaded model from memory (e.g. when switching away from offline mode). */
  async unload(): Promise<void> {
    if (wllamaInstance) {
      await wllamaInstance.exit();
      wllamaInstance = null;
      loadPromise = null;
    }
  },

  clear() {
    localStorage.removeItem(STATUS_KEY);
    offlineAI.unload();
    // Note: this does not clear the browser's own HTTP/IndexedDB cache of
    // the GGUF file — the next download() will be fast (served from cache)
    // rather than re-fetching 3 GB, which is usually what the student wants.
  },

  modelInfo: {
    repo: HF_REPO,
    file: HF_FILE,
    approxSizeGB: 3.1,
  },
};

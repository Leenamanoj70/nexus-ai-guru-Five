"use client";
/**
 * DoubtCameraMic — "Show Nexus Ai-Guru" live camera + mic + text
 * doubt-clearing panel.
 *
 * UI ported directly from the working "Secure Voice Channel" interface in
 * Nexus Justice (same account) — the floating glassmorphic transcript
 * console above a pill-shaped hardware dock, the 20-bar VoiceVisualizer,
 * and the connecting/connected/thinking/error status states are all the
 * same design, just re-themed (indigo/amber → Nexus Ai-Guru's board/marigold)
 * and re-purposed (legal counsel → maths doubt-clearing).
 *
 * Streaming logic (lib/gemini-live.ts) is the same Gemini Live pattern
 * already verified working in this codebase: 16kHz PCM audio in, 24kHz
 * PCM audio out, 2fps JPEG video frames, gemini-3.1-flash-live-preview.
 *
 * FIXED a real bug found on audit: the camera button used to call
 * stopHardware() (ending the whole call) if a mic-only session was
 * already active, instead of adding a camera stream. Camera is now
 * requested as its own independent video-only MediaStream
 * (videoStreamRef, separate from the audio streamRef), so it can be
 * added or removed mid-session without touching the audio pipeline or
 * the live Gemini connection at all.
 *
 * ADDED: a text input in the same panel — sent via sendClientContent(),
 * the correct API for a single text turn (verified against the real SDK
 * type definitions, not guessed) — distinct from sendRealtimeInput(),
 * which is for the continuous audio/video streams. Text, voice, and
 * camera all feed the same live conversation.
 */
import { useEffect, useRef, useState } from "react";
import { Video, VideoOff, Mic, X, Send } from "lucide-react";
import {
  GoogleGenAI, Modality, LIVE_MODEL,
  INPUT_SAMPLE_RATE, OUTPUT_SAMPLE_RATE, FRAME_RATE, JPEG_QUALITY,
  encodeBytes, decodeBytes, decodeAudioData, liveDoubtSystemPrompt,
  type LiveServerMessage, type Session,
} from "@/lib/gemini-live";
import { studentKey } from "@/lib/student-key";
import { boardName, languageInstruction, gradeBandGuidance } from "@/lib/teacher-prompts-client";
import { VoiceVisualizer } from "@/components/VoiceVisualizer";

type ConnStatus = "disconnected" | "connecting" | "connected" | "error";

interface Props {
  grade: string;
  boardId: string;
  languageId: string;
  onClose: () => void;
}

export function DoubtCameraMic({ grade, boardId, languageId, onClose }: Props) {
  const [status,   setStatus]   = useState<ConnStatus>("disconnected");
  const [error,    setError]    = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [isActivating,  setIsActivating]  = useState(false);
  const [isThinking,    setIsThinking]    = useState(false);
  const [cameraBusy,    setCameraBusy]    = useState(false); // adding/removing camera mid-session

  const [userTranscription, setUserTranscription] = useState("");
  const [aiTranscription,   setAiTranscription]   = useState("");
  const [textInput, setTextInput] = useState("");

  const videoRef          = useRef<HTMLVideoElement>(null);
  const canvasRef          = useRef<HTMLCanvasElement>(null);
  const streamRef           = useRef<MediaStream | null>(null);      // audio-bearing stream — set once, for the session's lifetime
  const videoStreamRef      = useRef<MediaStream | null>(null);      // camera-only stream — independent, addable/removable mid-session
  const sessionRef          = useRef<Session | null>(null);
  const audioCtxRef         = useRef<AudioContext | null>(null);
  const outputAudioCtxRef   = useRef<AudioContext | null>(null);
  const frameIntervalRef    = useRef<number | null>(null);
  const nextStartTimeRef    = useRef(0);
  const sourcesRef          = useRef<Set<AudioBufferSourceNode>>(new Set());
  const userTranscriptRef   = useRef("");
  const aiTranscriptRef     = useRef("");

  const apiKey = studentKey.get();
  const micOrCameraOn = status !== "disconnected";

  useEffect(() => {
    return () => stopHardware();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleHardware(type: "camera" | "mic") {
    if (!apiKey) { setError("Set up your free Gemini key in Settings first."); return; }

    // ── Not connected yet: start the whole session (mic always, camera if requested) ──
    if (!micOrCameraOn) {
      setIsActivating(true); setError(null);
      try {
        const wantsCamera = type === "camera";
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: wantsCamera ? { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } : false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: wantsCamera });
        }
        streamRef.current = stream;
        await startAiSession(stream);
        if (wantsCamera) await startVideoCapture(stream); // reuse the same stream's video track when starting fresh with camera on
      } catch {
        setError("Allow camera/microphone access in your browser settings.");
        setStatus("disconnected");
      } finally {
        setIsActivating(false);
      }
      return;
    }

    // ── Already connected: camera button now ADDS or REMOVES video only,
    // never touches the audio session or ends the call. This is the fix —
    // previously this branch called stopHardware(), ending the whole
    // session just because the student wanted to turn the camera on. ──
    if (type === "camera") {
      setCameraBusy(true);
      try {
        if (cameraEnabled) {
          stopVideoCapture();
        } else {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
          });
          await startVideoCapture(camStream);
        }
      } catch {
        setError("Allow camera access in your browser settings.");
      } finally {
        setCameraBusy(false);
      }
    }
  }

  async function startAiSession(stream: MediaStream) {
    if (!apiKey) return;
    setStatus("connecting");
    userTranscriptRef.current = ""; aiTranscriptRef.current = "";
    setUserTranscription(""); setAiTranscription("");

    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction = liveDoubtSystemPrompt({
      grade,
      boardName: boardName(boardId),
      gradeGuidance: gradeBandGuidance(grade),
      languageLine: languageInstruction(languageId),
    });

    const session = await ai.live.connect({
      model: LIVE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } } },
        systemInstruction,
      },
      callbacks: {
        onopen: () => { setStatus("connected"); setIsThinking(false); },
        onmessage: (msg: LiveServerMessage) => handleMessage(msg),
        onerror: () => { setStatus("error"); setIsThinking(false); },
        onclose: () => { setStatus("disconnected"); setIsThinking(false); },
      },
    });
    sessionRef.current = session;

    // ── Audio input: mic -> 16kHz PCM -> Gemini — set up once, for the session's lifetime ──
    const audioCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
    const source    = audioCtx.createMediaStreamSource(stream);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    const analyser  = audioCtx.createAnalyser();
    source.connect(analyser);

    processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) pcm[i] = input[i] * 32767;
      sessionRef.current?.sendRealtimeInput({
        audio: { data: encodeBytes(new Uint8Array(pcm.buffer)), mimeType: "audio/pcm;rate=16000" },
      });
      const level = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(level);
      setMicLevel(level.reduce((a, b) => a + b, 0) / level.length / 128);
    };
    source.connect(processor);
    processor.connect(audioCtx.destination);
    audioCtxRef.current = audioCtx;
  }

  /** Starts capturing + streaming video frames from the given stream —
   *  callable at initial session start OR added mid-session, independent
   *  of the audio pipeline. */
  async function startVideoCapture(camStream: MediaStream) {
    videoStreamRef.current = camStream;
    setCameraEnabled(true);
    if (videoRef.current) {
      videoRef.current.srcObject = camStream;
      await videoRef.current.play().catch(() => {});
    }
    frameIntervalRef.current = window.setInterval(() => {
      if (!videoRef.current || videoRef.current.videoWidth === 0 || !canvasRef.current) return;
      const ctx = canvasRef.current.getContext("2d");
      if (!ctx) return;
      canvasRef.current.width = 1024;
      canvasRef.current.height = 768;
      ctx.drawImage(videoRef.current, 0, 0, 1024, 768);
      canvasRef.current.toBlob(blob => {
        if (!blob) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(",")[1];
          sessionRef.current?.sendRealtimeInput({ video: { data: base64, mimeType: "image/jpeg" } });
        };
        reader.readAsDataURL(blob);
      }, "image/jpeg", JPEG_QUALITY);
    }, 1000 / FRAME_RATE);
  }

  /** Stops video only — audio session and Gemini connection stay
   *  untouched. Deliberately stops ONLY video tracks (never the blanket
   *  getTracks()) — when a session starts with camera already on,
   *  videoStreamRef and streamRef point at the same combined stream, so
   *  stopping "all tracks" here would have silently killed the
   *  microphone too. Found this by tracing the shared-stream case, not
   *  by assuming the two refs were always independent. */
  function stopVideoCapture() {
    if (frameIntervalRef.current !== null) clearInterval(frameIntervalRef.current);
    frameIntervalRef.current = null;
    videoStreamRef.current?.getVideoTracks().forEach(t => t.stop());
    videoStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraEnabled(false);
  }

  /** Sends a typed message into the SAME live conversation as voice/camera
   *  — sendClientContent() is the correct API for a single text turn
   *  (verified against the real @google/genai type definitions), distinct
   *  from sendRealtimeInput() used for the continuous audio/video streams. */
  function sendTextMessage() {
    const text = textInput.trim();
    if (!text || !sessionRef.current) return;
    sessionRef.current.sendClientContent({ turns: text, turnComplete: true });
    userTranscriptRef.current = text;
    setUserTranscription(text);
    setIsThinking(true);
    setTextInput("");
  }

  async function handleMessage(msg: LiveServerMessage) {
    const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      if (!outputAudioCtxRef.current) outputAudioCtxRef.current = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      const ctx = outputAudioCtxRef.current;
      nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
      const buffer = await decodeAudioData(decodeBytes(base64Audio), ctx);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(nextStartTimeRef.current);
      src.onended = () => sourcesRef.current.delete(src);
      nextStartTimeRef.current += buffer.duration;
      sourcesRef.current.add(src);
      setIsThinking(false);
    }

    if (msg.serverContent?.inputTranscription?.text) {
      userTranscriptRef.current = (userTranscriptRef.current + " " + msg.serverContent.inputTranscription.text).trim();
      setUserTranscription(userTranscriptRef.current);
      setIsThinking(true);
    }
    if (msg.serverContent?.outputTranscription?.text) {
      setIsThinking(false);
      aiTranscriptRef.current = (aiTranscriptRef.current + " " + msg.serverContent.outputTranscription.text).trim();
      setAiTranscription(aiTranscriptRef.current);
    }
    if (msg.serverContent?.turnComplete) {
      userTranscriptRef.current = ""; aiTranscriptRef.current = "";
      setUserTranscription(""); setAiTranscription("");
      setIsThinking(false);
    }
  }

  function stopHardware() {
    stopVideoCapture();
    sessionRef.current?.close();
    sessionRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    outputAudioCtxRef.current?.close().catch(() => {});
    outputAudioCtxRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setStatus("disconnected");
    setMicLevel(0);
    setIsThinking(false);
    setUserTranscription(""); setAiTranscription("");
    setTextInput("");
  }

  function handleClose() {
    stopHardware();
    onClose();
  }

  const statusLabel =
    status === "connected"  ? "Secure Voice Channel" :
    status === "connecting" ? "Connecting…" :
    status === "error"      ? "Connection error" : "Offline";

  const statusDotColor =
    status === "connected"  ? "bg-emerald-500 animate-pulse" :
    status === "connecting" ? "bg-marigold animate-pulse" :
    status === "error"      ? "bg-terracotta" : "bg-chalkdim/40";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm p-4 pb-8 sm:items-center">
      <div className="w-full max-w-sm flex flex-col items-center gap-4">

        {/* Camera preview + hidden canvas for frame capture */}
        <video ref={videoRef} autoPlay playsInline muted
          className={`w-full max-w-[220px] rounded-xl border border-board3 ${cameraEnabled && micOrCameraOn ? "block" : "hidden"}`} />
        <canvas ref={canvasRef} className="hidden" />

        {/* ── Floating transcript console — only shown once hardware is on ── */}
        {micOrCameraOn && (
          <div className="w-full rounded-2xl border border-board3 bg-[#0e1712]/95 shadow-2xl p-4 flex flex-col gap-3 relative">
            <div className="absolute -top-6 -left-6 w-24 h-24 bg-marigold/5 blur-[30px] rounded-full pointer-events-none" />
            <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-blue/5 blur-[30px] rounded-full pointer-events-none" />

            {/* Header */}
            <div className="flex items-center justify-between border-b border-board3/60 pb-2 z-10">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${statusDotColor}`} />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-marigold">
                  {statusLabel}
                </span>
              </div>
              <button onClick={handleClose} className="p-1 text-chalkdim hover:text-terracotta transition-colors" title="Close">
                <X size={14} />
              </button>
            </div>

            {/* Waveform */}
            <div className="z-10">
              <VoiceVisualizer
                volume={micLevel}
                isModelSpeaking={!!aiTranscription}
                isConnected={status === "connected"}
                isThinking={isThinking}
              />
            </div>

            {/* Transcript */}
            <div className="z-10 flex flex-col gap-2 text-left">
              {userTranscription && (
                <div className="font-mono text-xs italic text-chalkdim px-1 max-h-24 overflow-y-auto">
                  "{userTranscription}"
                </div>
              )}

              {aiTranscription ? (
                <div className="rounded-xl border border-marigold/15 bg-board/95 p-3 max-h-56 overflow-y-auto shadow-inner">
                  <div className="mb-1 font-mono text-[9px] font-black uppercase tracking-widest text-marigold">
                    Nexus Ai-Guru response
                  </div>
                  <div className="text-[13px] leading-relaxed text-chalk whitespace-pre-wrap">
                    {aiTranscription}
                  </div>
                </div>
              ) : isThinking ? (
                <div className="rounded-xl border border-marigold/10 bg-board/60 p-2.5 flex items-center gap-2 animate-pulse">
                  <div className="flex gap-0.5 h-2.5 items-end shrink-0">
                    <span className="w-0.5 h-1.5 rounded-full bg-marigold animate-bounce [animation-delay:0ms]" />
                    <span className="w-0.5 h-2.5 rounded-full bg-marigold animate-bounce [animation-delay:150ms]" />
                    <span className="w-0.5 h-1.5 rounded-full bg-marigold animate-bounce [animation-delay:300ms]" />
                  </div>
                  <p className="font-mono text-[9px] italic font-bold uppercase tracking-wider text-marigold">
                    Thinking…
                  </p>
                </div>
              ) : status === "error" ? (
                <div className="rounded-xl border border-terracotta/20 bg-terracotta/5 p-2.5">
                  <div className="mb-0.5 font-mono text-[9px] font-black uppercase tracking-widest text-terracotta">
                    ⚠ Connection problem
                  </div>
                  <p className="text-[11px] text-chalkdim leading-snug">
                    Check your camera/microphone permissions, or try again.
                  </p>
                </div>
              ) : !userTranscription && (
                <div className="rounded-xl border border-dashed border-board3 bg-board/40 py-1 text-center font-mono text-[10px] italic text-chalkdim">
                  🎙️ Ask your doubt now, or type below…
                </div>
              )}
            </div>

            {/* ── Text input — same panel, same live conversation as voice/camera ── */}
            {status === "connected" && (
              <div className="z-10 flex items-center gap-2 border-t border-board3/60 pt-2.5">
                <input
                  value={textInput}
                  onChange={e => setTextInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && sendTextMessage()}
                  placeholder="Or type your doubt…"
                  className="flex-1 rounded-lg border border-board3 bg-board px-3 py-2 text-xs text-chalk placeholder:text-chalkdim/60 focus:outline-none focus:border-marigold"
                />
                <button onClick={sendTextMessage} disabled={!textInput.trim()}
                  className="shrink-0 rounded-lg bg-marigold p-2 text-board hover:bg-marigolddim disabled:opacity-40 transition-colors">
                  <Send size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {error && <div className="text-xs text-terracotta text-center">{error}</div>}
        {!apiKey && (
          <div className="text-xs text-terracotta text-center">
            Set up your free Gemini key in Settings to use this.
          </div>
        )}

        {/* ── Bottom hardware dock ── */}
        <div className="flex items-center gap-3 rounded-full border border-board3 bg-board/95 backdrop-blur-xl px-4 py-2.5 shadow-2xl">
          <button
            onClick={() => toggleHardware("camera")}
            disabled={isActivating || cameraBusy}
            title={cameraEnabled ? "Turn off camera" : "Turn on camera"}
            className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all disabled:opacity-50 ${
              cameraEnabled ? "bg-marigold border-marigold text-board scale-110 shadow-[0_0_20px_rgba(232,163,61,0.5)]" : "bg-board2 border-board3 text-chalkdim hover:text-chalk"
            }`}>
            {cameraEnabled ? <Video size={20} /> : <VideoOff size={20} />}
          </button>

          {micOrCameraOn ? (
            <button onClick={handleClose} title="End session"
              className="w-12 h-12 rounded-full flex items-center justify-center bg-terracotta border border-terracotta text-white shadow-[0_0_18px_rgba(214,138,99,0.5)] hover:scale-105 active:scale-95 transition-transform">
              <X size={20} />
            </button>
          ) : (
            <button onClick={() => toggleHardware("mic")} disabled={isActivating} title="Start voice"
              className="w-12 h-12 rounded-full flex items-center justify-center border-2 bg-terracotta/10 border-terracotta/30 text-terracotta hover:text-terracotta/80 disabled:opacity-50 transition-colors">
              <Mic size={20} />
            </button>
          )}

          <div className="hidden sm:block h-8 w-px bg-board3 mx-1" />
          <div className="hidden sm:flex flex-col justify-center pr-1">
            <span className="font-mono text-[9px] font-black uppercase tracking-[0.3em] text-marigold leading-none">
              Nexus Ai-Guru
            </span>
            <span className="mt-1.5 flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-widest">
              <span className={`w-1.5 h-1.5 rounded-full ${statusDotColor}`} />
              <span className={status === "connected" ? "text-emerald-400" : status === "connecting" ? "text-marigold" : "text-chalkdim"}>
                {micOrCameraOn ? (status === "connected" ? "Active" : "Connecting…") : "Offline"}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

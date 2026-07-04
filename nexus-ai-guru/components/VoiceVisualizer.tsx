"use client";
/**
 * Animated voice waveform — ported directly from the working Nexus Justice
 * "Secure Voice Channel" UI (same account, same Gemini Live pattern).
 * Same 20-bar Framer Motion animation logic verbatim; only the color
 * changed (Nexus Justice's amber → Nexus Ai-Guru's marigold, which are
 * visually almost identical, so this stays true to the original design).
 */
import { motion } from "motion/react";

interface VoiceVisualizerProps {
  volume: number;
  isModelSpeaking: boolean;
  isConnected: boolean;
  isThinking?: boolean;
}

export function VoiceVisualizer({ volume, isModelSpeaking, isConnected, isThinking }: VoiceVisualizerProps) {
  const bars = Array.from({ length: 20 });

  return (
    <div className="flex items-center justify-center gap-1.5 h-12 w-full select-none">
      {bars.map((_, i) => (
        <motion.div
          key={i}
          className="w-1.5 rounded-full"
          style={{
            background: isModelSpeaking
              ? "#e8a33d"
              : isThinking
              ? "rgba(232,163,61,0.8)"
              : isConnected
              ? "rgba(232,163,61,0.4)"
              : "rgba(244,241,232,0.2)",
            boxShadow: isModelSpeaking
              ? "0 0 15px rgba(232,163,61,0.6)"
              : isThinking
              ? "0 0 15px rgba(232,163,61,0.45)"
              : isConnected
              ? "0 0 10px rgba(232,163,61,0.2)"
              : "none",
          }}
          animate={{
            height: isConnected
              ? isModelSpeaking
                ? [12, 48, 16, 36, 12]
                : isThinking
                ? [20, 20, 20]
                : [8, 8 + volume * 150, 8]
              : 4,
            opacity: isConnected ? (isThinking ? [0.4, 1, 0.4] : 1) : 0.3,
          }}
          transition={{
            duration: isModelSpeaking ? 0.4 + Math.random() * 0.4 : isThinking ? 1.2 : 0.1,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * (isThinking ? 0.08 : 0.04),
          }}
        />
      ))}
    </div>
  );
}

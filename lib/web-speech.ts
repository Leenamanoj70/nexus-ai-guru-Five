/**
 * Language code mapping for the browser's built-in Web Speech API
 * (speechSynthesis) — free, always available, no external service or
 * API key needed. This is now the app's only text-to-speech mechanism
 * (an earlier Sarvam AI integration was removed — this app standardizes
 * on the student's Gemini BYOK key for everything, not a second
 * external service with its own key).
 *
 * Honest limitation, not hidden: Web Speech voice quality for Indian
 * languages varies significantly by device/browser — it's often weaker
 * for Malayalam/Tamil/Kannada/Telugu than for English, since it depends
 * entirely on whatever voices are installed on that device. There's no
 * server-side quality control possible here, unlike a hosted TTS API.
 */
export const WEB_SPEECH_LANG: Record<string, string> = {
  english:   "en-IN",
  malayalam: "ml-IN",
  tamil:     "ta-IN",
  kannada:   "kn-IN",
  hindi:     "hi-IN",
  telugu:    "te-IN",
};

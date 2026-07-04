/**
 * Google Cloud Storage adapter.
 *
 * Setup (one-time):
 *  1. Create a GCS bucket → upload study materials into it (any folder structure).
 *  2. Create a Service Account with Storage Object Viewer → download JSON key.
 *  3. Set GCS_KEY_JSON and GCS_BUCKET in .env.local.
 *
 * Files are never made public — the app generates short-lived signed URLs
 * (1 hour) that students use to download directly from GCS without going
 * through the Next.js server, keeping bandwidth costs near zero.
 */
import { Storage } from "@google-cloud/storage";

function getStorage() {
  const keyJson = process.env.GCS_KEY_JSON;
  if (!keyJson) {
    throw new Error("GCS is not configured. Set GCS_KEY_JSON in .env.local.");
  }
  const credentials = JSON.parse(keyJson);
  return new Storage({ credentials });
}

function getBucket() {
  const bucket = process.env.GCS_BUCKET;
  if (!bucket) throw new Error("Set GCS_BUCKET in .env.local.");
  return getStorage().bucket(bucket);
}

export async function listGCSFolder(prefix = ""): Promise<{
  name: string; size: number; updated: string; contentType: string;
}[]> {
  const [files] = await getBucket().getFiles({ prefix, delimiter: "/" });
  return files.map(f => ({
    name:        f.name,
    size:        Number(f.metadata.size || 0),
    updated:     f.metadata.updated || "",
    contentType: f.metadata.contentType || "application/octet-stream",
  }));
}

/**
 * Returns a signed URL valid for 1 hour.
 * The student's browser downloads directly from GCS — no bandwidth through the app server.
 */
export async function signedDownloadUrl(objectName: string): Promise<string> {
  const [url] = await getBucket()
    .file(objectName)
    .getSignedUrl({ action: "read", expires: Date.now() + 60 * 60 * 1000 });
  return url;
}

/**
 * Uploads bytes (e.g. an AI-generated illustration) to GCS under the given
 * object name. Used by the Creator Studio's image generation flow — keeps
 * generated images out of Firestore (which has a 1 MiB per-document limit
 * that a base64-encoded image can easily exceed) and reuses the same
 * download/materials pipeline already built for admin-sourced files.
 */
export async function uploadToGCS(
  objectName: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  await getBucket().file(objectName).save(bytes, { contentType, resumable: false });
}

/**
 * Downloads an object's raw bytes — used when the server itself needs
 * the file content (e.g. re-sending a student's already-uploaded
 * textbook page to Gemini to generate an additional material, without
 * asking them to upload it again).
 */
export async function downloadFromGCS(objectName: string): Promise<{ bytes: Buffer; contentType: string }> {
  const file = getBucket().file(objectName);
  const [bytes] = await file.download();
  const [metadata] = await file.getMetadata();
  return { bytes, contentType: metadata.contentType || "application/octet-stream" };
}

export function gcsNameToFileType(name: string): "pdf" | "image" | "video" | "other" {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf")                             return "pdf";
  if (["jpg","jpeg","png","webp"].includes(ext)) return "image";
  if (["mp4","webm","mkv"].includes(ext))        return "video";
  return "other";
}

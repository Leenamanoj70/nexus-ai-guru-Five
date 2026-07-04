"use client";
/**
 * Student's own Google Drive — a completely separate connection from the
 * admin's Drive/GCS credentials used to source study materials
 * (lib/storage/drive.ts, lib/storage/gcs.ts). This one authorizes access
 * to the STUDENT's personal Drive, entirely client-side, so a material can
 * be saved there instead of the device's local storage when space is tight.
 *
 * Uses Google Identity Services (GIS) implicit token flow — no server
 * involvement, no student credentials ever touch Nexus Ai-Guru's backend.
 * Scope is drive.file (the narrowest Drive scope: the app can only see
 * files it created), not full Drive access.
 *
 * SETUP:
 *   1. Google Cloud Console → APIs & Services → Credentials
 *   2. Create an OAuth 2.0 Client ID → Application type: Web application
 *   3. Add your app's URL (and http://localhost:3000 for dev) to
 *      "Authorized JavaScript origins"
 *   4. Put the Client ID in NEXT_PUBLIC_GOOGLE_CLIENT_ID (safe to expose —
 *      OAuth client IDs are public by design, unlike API keys)
 */

declare global {
  interface Window { google?: any }
}

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise((resolve, reject) => {
    if (typeof window === "undefined") return resolve();
    if (window.google?.accounts?.oauth2) return resolve();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Google Sign-In. Check your internet connection."));
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export function isDriveConfigured(): boolean {
  return !!CLIENT_ID;
}

/**
 * Opens the student's Google account picker/consent screen and resolves
 * with a short-lived access token (used only in-memory, never stored).
 */
export async function requestStudentDriveAccess(): Promise<string> {
  if (!CLIENT_ID) {
    throw new Error("Saving to Google Drive isn't set up for this app yet.");
  }
  await loadGoogleIdentityServices();

  return new Promise((resolve, reject) => {
    try {
      const tokenClient = window.google!.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (response: any) => {
          if (response.error) reject(new Error(response.error_description || response.error));
          else resolve(response.access_token);
        },
      });
      tokenClient.requestAccessToken();
    } catch (e: any) {
      reject(new Error(e?.message || "Could not open Google sign-in."));
    }
  });
}

/**
 * Uploads a Blob to the student's Drive using their access token.
 * The file never touches the device's persistent storage — it streams
 * from memory (fetched from our download endpoint) straight to Drive.
 */
export async function uploadToStudentDrive(
  blob: Blob,
  filename: string,
  mimeType: string,
  accessToken: string,
): Promise<{ id: string; webViewLink?: string }> {
  const metadata = { name: filename, mimeType };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", blob);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: form },
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Drive upload failed (${res.status}).`);
  }
  return res.json();
}

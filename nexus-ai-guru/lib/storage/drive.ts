/**
 * Google Drive storage adapter.
 *
 * Setup (one-time):
 *  1. Create a Google Cloud project → enable Drive API.
 *  2. Create a Service Account → download JSON key → set GOOGLE_SA_KEY env var.
 *  3. Share the folder(s) you want students to access with the service account email.
 *
 * Alternatively, set GOOGLE_DRIVE_API_KEY (read-only API key) for public/shared-link folders.
 */
import { google } from "googleapis";

function getDriveClient() {
  const saKey = process.env.GOOGLE_SA_KEY;
  if (saKey) {
    const creds  = JSON.parse(saKey);
    const auth   = new google.auth.GoogleAuth({
      credentials: creds,
      scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    });
    return google.drive({ version: "v3", auth });
  }
  // Fallback: API key (only works for public / shared-link files)
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (apiKey) {
    return google.drive({ version: "v3", auth: apiKey });
  }
  throw new Error(
    "Google Drive is not configured. Set GOOGLE_SA_KEY (service account JSON) " +
    "or GOOGLE_DRIVE_API_KEY in your .env.local file.",
  );
}

export async function listDriveFolder(folderId: string): Promise<{
  id: string; name: string; mimeType: string; size: string; modifiedTime: string;
}[]> {
  const drive = getDriveClient();
  const res = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: "files(id,name,mimeType,size,modifiedTime)",
    pageSize: 200,
    orderBy: "name",
  });
  return (res.data.files || []) as any[];
}

export async function listDriveRoot(): Promise<{
  id: string; name: string; mimeType: string; size: string; modifiedTime: string;
}[]> {
  const rootFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!rootFolderId) {
    throw new Error(
      "Set GOOGLE_DRIVE_FOLDER_ID to the Drive folder ID containing your study materials.",
    );
  }
  return listDriveFolder(rootFolderId);
}

export function mimeToFileType(mime: string): "pdf" | "image" | "video" | "other" {
  if (mime === "application/pdf")              return "pdf";
  if (mime.startsWith("image/"))               return "image";
  if (mime.startsWith("video/"))               return "video";
  return "other";
}

/**
 * Download a Drive file and pipe it to a Node.js Readable stream.
 * Used by /api/student/materials/[id]/download for Drive-sourced materials.
 */
export async function streamDriveFile(fileId: string): Promise<{
  stream: NodeJS.ReadableStream; mimeType: string; name: string;
}> {
  const drive = getDriveClient();

  // Get metadata first so we can set the correct Content-Type
  const meta = await drive.files.get({ fileId, fields: "name,mimeType,exportLinks" });
  const name = meta.data.name || "file";
  let mimeType = meta.data.mimeType || "application/octet-stream";

  // Google Workspace files (Docs, Sheets, Slides) need export
  const exportLinks = meta.data.exportLinks || {};
  let res: any;
  if (mimeType === "application/vnd.google-apps.document") {
    res = await drive.files.export({ fileId, mimeType: "application/pdf" }, { responseType: "stream" });
    mimeType = "application/pdf";
  } else if (Object.keys(exportLinks).length > 0) {
    res = await drive.files.export({ fileId, mimeType: "application/pdf" }, { responseType: "stream" });
    mimeType = "application/pdf";
  } else {
    res = await drive.files.get({ fileId, alt: "media" }, { responseType: "stream" });
  }

  return { stream: res.data, mimeType, name };
}

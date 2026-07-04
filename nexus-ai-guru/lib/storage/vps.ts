/**
 * VPS / local filesystem adapter.
 *
 * Study materials are placed in:
 *   [project root]/public/materials/
 *
 * Next.js (and nginx in production) serves /public/ as static files,
 * so files here are available at https://yourdomain.com/materials/filename.pdf
 *
 * The app doesn't need to proxy VPS files — it just redirects the student
 * to the static URL, which nginx serves directly at zero CPU cost.
 *
 * Directory structure is up to the admin:
 *   public/materials/maths/class8/
 *   public/materials/science/class6/
 *   etc.
 */
import { readdirSync, statSync, existsSync } from "fs";
import path from "path";

const MATERIALS_DIR = path.join(process.cwd(), "public", "materials");

export interface VPSFile {
  name:        string;   // filename only
  relativePath:string;   // relative to public/materials/, used as sourceRef
  size:        number;
  modified:    string;
  fileType:    "pdf" | "image" | "video" | "other";
}

function fileType(name: string): "pdf" | "image" | "video" | "other" {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf")                              return "pdf";
  if (["jpg","jpeg","png","webp"].includes(ext))  return "image";
  if (["mp4","webm","mkv"].includes(ext))         return "video";
  return "other";
}

export function listVPSFiles(subfolder = ""): VPSFile[] {
  const dir = path.join(MATERIALS_DIR, subfolder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(f => !f.startsWith("."))
    .map(f => {
      const abs  = path.join(dir, f);
      const stat = statSync(abs);
      if (stat.isDirectory()) return null;
      const rel = subfolder ? `${subfolder}/${f}` : f;
      return { name: f, relativePath: rel, size: stat.size, modified: stat.mtime.toISOString(), fileType: fileType(f) };
    })
    .filter(Boolean) as VPSFile[];
}

/** Public URL for a VPS file served by nginx/Next.js static serving */
export function vpsPublicUrl(relativePath: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  return `${base}/materials/${relativePath}`;
}

import { cookies } from "next/headers";

export type Role = "student" | "parent" | "school" | "admin";

export interface Session {
  userId: string;
  role: Role;
  name: string;
}

// TODO: replace with real session storage (NextAuth, Clerk, or a custom
// JWT + DB lookup). This stub just reads a plain cookie so the route
// structure and middleware can be wired up and tested locally before
// real auth exists.
export function getSession(): Session | null {
  const raw = cookies().get("gg_session")?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

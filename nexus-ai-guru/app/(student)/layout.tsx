import Link from "next/link";
import { ReactNode } from "react";
import { NewMaterialsIndicator } from "@/components/NewMaterialsIndicator";
import { DevBypassBanner } from "@/components/DevBypassBanner";

// No PortalShell here on purpose — students authenticate via /login
// (student mode) rather than the admin/parent/school portal pattern in
// components/PortalShell.tsx — this layout is its own lightweight nav.
export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <DevBypassBanner />
      <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="font-display text-xl text-chalk">
          Nexus Ai-Guru
        </Link>
      </div>
      <div className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-board3 bg-board2 p-1 w-fit max-w-full">
        <Link href="/dashboard"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Home
        </Link>
        <Link href="/study-materials"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Study Materials
        </Link>
        <Link href="/classroom"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Classroom
        </Link>
        <Link href="/homework"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Homework
        </Link>
        <Link href="/practice"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Practice
        </Link>
        <Link href="/virtual-lab"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Virtual Lab
        </Link>
        <Link href="/virtual-lab"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Virtual Lab
        </Link>
        <Link href="/materials"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap inline-flex items-center">
          Materials<NewMaterialsIndicator variant="dot" />
        </Link>
        <Link href="/progress"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Progress
        </Link>
        <Link href="/messages"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Messages
        </Link>
        <Link href="/profile"
          className="rounded-lg px-3.5 py-1.5 font-mono text-[11px] text-chalkdim hover:text-chalk whitespace-nowrap">
          Profile
        </Link>
      </div>
      {children}
      </div>
    </>
  );
}

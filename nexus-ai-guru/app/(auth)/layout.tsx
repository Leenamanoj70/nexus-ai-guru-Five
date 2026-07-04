import Link from "next/link";
import { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-start justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href="/" className="mb-8 block text-center font-display text-2xl text-chalk">
          Nexus Ai-Guru
        </Link>
        {children}
      </div>
    </div>
  );
}

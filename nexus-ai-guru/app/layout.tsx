import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "Nexus Ai-Guru — AI Maths Teacher",
  description: "An AI maths teacher for Indian schools, in your own language.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Nexus Ai-Guru",
  },
};

export const viewport: Viewport = {
  themeColor: "#e8a33d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-body">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}

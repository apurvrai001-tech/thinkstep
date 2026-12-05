import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "Nomi — Learn by thinking", icons: "/favicon.svg" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#111210] text-[#f4f2eb] antialiased">{children}</body>
    </html>
  );
}

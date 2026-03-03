import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "Novel Content Automation",
  description: "1-click pipeline: DeepSeek → Grok → AI33 → Kling → FFmpeg",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">
        <Toaster
          position="top-right"
          toastOptions={{
            style: { background: "#1e293b", color: "#e2e8f0", border: "1px solid #334155" },
          }}
        />
        {children}
      </body>
    </html>
  );
}

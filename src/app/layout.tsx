import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ULTRON — Advanced Personal AI Assistant",
  description:
    "Voice-first futuristic personal AI operating system powered by Google Gemini, ElevenLabs, Supabase, and Google Workspace.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/ultron-icon.svg",
    apple: "/icons/ultron-icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ULTRON",
  },
};

export const viewport: Viewport = {
  themeColor: "#06101f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased selection:bg-orange-500/30 selection:text-orange-100">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', () => {
                  navigator.serviceWorker.register('/sw.js').catch(() => {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { themeKey, themes } from "@/components/shell/themes";
import "./globals.css";

export const metadata: Metadata = {
  title: "Depth · DSA Roadmap",
  description: "Offline-first personal spaced-practice DSA roadmap and problem tracker.",
  applicationName: "Depth",
  appleWebApp: {
    capable: true,
    title: "Depth",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#101115",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            const theme = localStorage.getItem(${JSON.stringify(themeKey)});
            if (${JSON.stringify(themes)}.includes(theme)) {
              document.documentElement.dataset.theme = theme;
            }
          } catch {}
        ` }} />
      </head>
      <body className="bg-canvas font-sans text-ink-primary antialiased">
        {children}
      </body>
    </html>
  );
}

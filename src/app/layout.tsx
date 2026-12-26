import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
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
  themeColor: "#0b0e14",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} dark`}>
      <body className="bg-canvas font-sans text-ink-primary antialiased">
        {children}
      </body>
    </html>
  );
}

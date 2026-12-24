import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Depth · DSA Roadmap",
  description: "Personal spaced-practice DSA roadmap and problem tracker.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} dark`}>
      <body className="bg-[#080808] font-sans text-[#FAFAFA] antialiased">
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Sans } from "next/font/google";

import { Providers } from "@/components/providers";

import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Decision Queue",
  description:
    "Clear decision debt from inbox + calendar — ranked by deadline and consequence, with wired next actions, drafts, and sendable replies. Demo fixtures or live Gmail/Calendar.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${display.variable} ${sans.variable} ${sans.className} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

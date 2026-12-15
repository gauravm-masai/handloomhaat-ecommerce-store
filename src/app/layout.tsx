import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Source_Serif_4 } from "next/font/google";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/ui/SkipLink";
import "./globals.css";

const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: "600",
  display: "swap",
  variable: "--font-source-serif",
  fallback: ["Georgia"],
});

const sans = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-inter",
  fallback: ["system-ui"],
});

export const metadata: Metadata = {
  title: "HandloomHaat",
  description: "Handloom sarees and ethnic wear, by weave, region and maker.",
};

// Menus and footer text are edited in the database and must show on the next load, on every
// page including the 404, so no page is built ahead of time.
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <SkipLink />
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}

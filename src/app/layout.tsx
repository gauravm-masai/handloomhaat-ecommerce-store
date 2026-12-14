import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HandloomHaat",
  description: "Handloom sarees and ethnic wear, by weave, region and maker.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body className="antialiased">{children}</body>
    </html>
  );
}

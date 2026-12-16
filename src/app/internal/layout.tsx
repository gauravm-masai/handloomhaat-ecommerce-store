import type { Metadata } from "next";

export const metadata: Metadata = { title: "HandloomHaat Staff", robots: { index: false, follow: false } };

export default function StaffLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="flex-1">{children}</div>;
}

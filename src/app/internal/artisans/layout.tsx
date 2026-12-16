import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

/** Those who manage artisans or their work; each page checks its own grant. Every read and change checks again on the server. */
export default function ArtisansLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission={["artisan.profile.manage", "production.update"]}>{children}</WorkspaceGate>;
}

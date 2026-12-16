import { WorkspaceGate } from "@/components/staff/WorkspaceGate";
import { WORKSPACES } from "@/modules/staff-auth/landing";

/** Any marketing grant opens the workspace. Every page, read and change checks its own. */
export default function MarketingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const workspace = WORKSPACES.find((w) => w.home === "/internal/marketing/campaigns");
  return <WorkspaceGate permission={workspace?.permission ?? []}>{children}</WorkspaceGate>;
}

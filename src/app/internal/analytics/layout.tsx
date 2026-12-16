import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

/** The Business Owner's read-only workspace. Each page and read checks its own grant too. */
export default function AnalyticsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission={["report.dashboard.view", "report.report.view"]}>{children}</WorkspaceGate>;
}

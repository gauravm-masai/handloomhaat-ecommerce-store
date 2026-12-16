import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

export default function SupportLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission={["support.escalation.handle", "order.all.view", "settings.operational.change"]}>{children}</WorkspaceGate>;
}

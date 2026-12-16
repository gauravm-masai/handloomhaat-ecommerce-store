import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

export default function FinanceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission="payment.dispute.advise">{children}</WorkspaceGate>;
}

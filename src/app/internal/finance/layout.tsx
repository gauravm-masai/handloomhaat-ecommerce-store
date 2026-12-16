import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

export default function FinanceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission={["refund.process", "payment.dispute.advise", "payment.record.view", "invoice.view", "settings.financial.change"]}>{children}</WorkspaceGate>;
}

import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

export default function MailLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission="mail.read">{children}</WorkspaceGate>;
}

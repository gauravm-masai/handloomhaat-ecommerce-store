import { PROTECTED_NOTE } from "@/components/staff/notes";
import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

/** Only the Access Administrator gets the workspace. Pages and actions check again themselves. */
export default function AccessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <WorkspaceGate permission="access.staff.manage" note={PROTECTED_NOTE}>
      {children}
    </WorkspaceGate>
  );
}

import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

/** The artisan's own workspace. Every read and change checks again which maker is theirs. */
export default function MakerLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission={["artisan.own.edit", "production.assigned.update", "artisan.earnings.own.view"]}>{children}</WorkspaceGate>;
}

import { WorkspaceGate } from "@/components/staff/WorkspaceGate";

/** Anyone with catalogue view access. Every read checks again on the server. */
export default function CatalogLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate permission="catalog.view">{children}</WorkspaceGate>;
}

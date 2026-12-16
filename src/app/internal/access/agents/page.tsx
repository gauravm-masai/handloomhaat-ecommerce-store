import { Note, PageHeading, Panel, Pill } from "@/components/staff/ui";
import { PERMISSIONS, ROLE_CODES } from "@/modules/access/permissions";
import { listRoles } from "@/modules/access/roles";
import { requireStaff } from "@/modules/staff-auth/session";

// What each agent may not decide, and who takes over (PRD-02 J06).
const LIMITS: Record<string, { never: string[]; handoff: string }> = {
  [ROLE_CODES.aiSupport]: {
    never: ["Approve or process a refund", "Make a decision reserved for a person", "Sign in as staff or grant itself access"],
    handoff: "Critical cases pass to a Human Customer Support Executive with their context. Refund requests wait for a Human Finance Manager.",
  },
  [ROLE_CODES.aiFinance]: {
    never: ["Process a refund", "Change financial settings", "Sign in as staff or grant itself access"],
    handoff: "It prepares refund requests. Only a Human Finance Manager processes them.",
  },
};

/** Read only: there is nothing to edit or operate here. */
export default async function AgentsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("access.permission.view")) return null;
  const agents = (await listRoles(actor.id)).filter((r) => r.code in LIMITS);

  return (
    <>
      <PageHeading title="AI agents" />
      {agents.length ? null : <Note>No AI agents are set up. Run the staff setup script.</Note>}
      <div className="grid gap-6 xl:grid-cols-2">
        {agents.map((agent) => (
          <Panel key={agent.id}>
            <div className="flex flex-col gap-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="type-section text-peacock">{agent.name}</h2>
                <Pill>Automated</Pill>
              </div>
              <p className="type-label text-muted">Record scope: {agent.scope}</p>
              <h3 className="font-semibold">Permitted actions</h3>
              <ul className="type-label list-disc pl-5">
                {agent.permissions.map((p) => (
                  <li key={p}>{PERMISSIONS.get(p)?.label ?? p}</li>
                ))}
              </ul>
              <h3 className="font-semibold">Not allowed</h3>
              <ul className="type-label list-disc pl-5">
                {LIMITS[agent.code].never.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <h3 className="font-semibold">Human handoff</h3>
              <p className="type-label">{LIMITS[agent.code].handoff}</p>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}

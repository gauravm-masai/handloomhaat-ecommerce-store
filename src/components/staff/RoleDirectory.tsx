"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { retireRoleAction, saveRoleAction } from "@/modules/access/actions";
import { GRANTABLE_GROUPS, PERMISSIONS } from "@/modules/access/permissions";
import type { RoleView } from "@/modules/access/roles";
import { Dialog } from "./Dialog";
import { Alert, control, Note, PageHeading, Pager, Panel, Pill, td, textButton, th } from "./ui";

const SIZE = 6;
const PROBLEMS: Record<string, string> = {
  name: "Enter a role name of up to 48 characters.",
  duplicate: "Another role already uses that name.",
  permission: "One of those permissions cannot be granted.",
  locked: "This role can no longer be changed.",
  changed: "The staff holding this role have changed. Check the list below and decide again.",
  replacement: "Choose what happens to the people who hold this role.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

const labelOf = (code: string) => PERMISSIONS.get(code)?.label ?? code;
const staffList = (role: RoleView) => role.staff.map((s) => `${s.name}${s.status === "ACTIVE" ? "" : " (inactive)"} · ${s.id.slice(0, 8)}`);

type Open = { view: "inspect" | "edit" | "retire"; id: string } | { view: "create" } | null;

export function RoleDirectory({ roles }: { roles: RoleView[] }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState("");

  const q = search.trim().toLowerCase();
  const found = roles.filter((r) => (!type || r.type === type) && [r.name, ...r.permissions.map(labelOf)].join(" ").toLowerCase().includes(q));
  const pages = Math.max(1, Math.ceil(found.length / SIZE));
  const shown = Math.min(page, pages);
  const role = open && "id" in open ? roles.find((r) => r.id === open.id) : undefined;
  const close = () => setOpen(null);
  const done = (message: string, next: Open = null) => {
    setNotice(message);
    setOpen(next);
  };

  return (
    <>
      <PageHeading
        title="Roles & permissions"
        action={
          <Button variant="accent" onClick={() => setOpen({ view: "create" })}>
            ＋ Create role
          </Button>
        }
      />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search"
            aria-label="Search roles or permissions"
            placeholder="Search roles or permissions"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={`${control} min-w-56 flex-1`}
          />
          <select
            aria-label="Type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            className={control}
          >
            <option value="">All types</option>
            <option>Default</option>
            <option>Custom</option>
            <option>Retired</option>
          </select>
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">Roles</caption>
            <thead className="bg-sage">
              <tr>
                <th scope="col" className={th}>Role</th>
                <th scope="col" className={th}>Record scope</th>
                <th scope="col" className={th}>Type</th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {found.slice((shown - 1) * SIZE, shown * SIZE).map((r) => (
                <tr key={r.id} className="border-t border-parchment hover:bg-sage/40">
                  <td className={`${td} break-words font-semibold`}>{r.name}</td>
                  <td className={td}>{r.scope}</td>
                  <td className={td}>
                    <Pill tone={r.type === "Retired" ? "off" : "plain"}>{r.type}</Pill>
                  </td>
                  <td className={td}>
                    <button type="button" aria-label={`Inspect ${r.name}`} className={textButton} onClick={() => setOpen({ view: "inspect", id: r.id })}>
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {found.length ? (
          <Pager page={shown} pages={pages} total={found.length} size={SIZE} onPage={setPage} />
        ) : (
          <div className="flex flex-wrap items-center gap-4 p-4">
            <p className="type-label">No matching records.</p>
            <button
              type="button"
              className={textButton}
              onClick={() => {
                setSearch("");
                setType("");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </Panel>

      {open?.view === "create" ? (
        <Dialog title="Create custom role" onClose={close}>
          <RoleForm onCancel={close} onSaved={(id) => done("Role created.", { view: "inspect", id })} />
        </Dialog>
      ) : null}

      {role && open?.view === "inspect" ? (
        <Dialog key="inspect" title={role.name} onClose={close}>
          <p className="type-label text-muted">
            {role.type} · {role.scope}
          </p>
          {role.type === "Default" ? <Note>{role.note ?? "Default role. Read only."}</Note> : null}
          {role.type === "Retired" ? <Note>This role is retired and cannot be assigned.</Note> : null}
          {role.type === "Custom" ? (
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => setOpen({ view: "edit", id: role.id })}>
                Edit permissions
              </Button>
              <Button variant="secondary" onClick={() => setOpen({ view: "retire", id: role.id })}>
                Retire role
              </Button>
            </div>
          ) : null}
          <h3 className="font-semibold">Allowed actions</h3>
          {role.permissions.length ? (
            <ul className="type-label flex flex-col gap-1">
              {role.permissions.map((p) => (
                <li key={p}>
                  ✓ {labelOf(p)}
                  {role.type === "Default" ? null : <span className="text-muted"> · {PERMISSIONS.get(p)?.scope}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-label">No permissions granted.</p>
          )}
          {role.type !== "Retired" && (role.assignable || role.code === "access_admin") ? (
            <>
              <h3 className="font-semibold">Assigned staff</h3>
              <StaffNames role={role} />
            </>
          ) : null}
        </Dialog>
      ) : null}

      {role && role.type === "Custom" && open?.view === "edit" ? (
        <Dialog key="edit" title="Edit permissions" onClose={close}>
          <RoleForm role={role} onCancel={() => setOpen({ view: "inspect", id: role.id })} onSaved={(id) => done("Role saved. Changes apply on the next action.", { view: "inspect", id })} />
        </Dialog>
      ) : null}

      {role && role.type === "Custom" && open?.view === "retire" ? (
        <Dialog key="retire" title={`Retire ${role.name}`} onClose={close}>
          <RetireForm role={role} roles={roles} onCancel={() => setOpen({ view: "inspect", id: role.id })} onRetired={() => done("Role retired.")} />
        </Dialog>
      ) : null}
    </>
  );
}

function StaffNames({ role }: { role: RoleView }) {
  if (!role.staff.length) return <p className="type-label">None</p>;
  return (
    <ul className="type-label list-disc pl-5">
      {staffList(role).map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

function RoleForm({ role, onCancel, onSaved }: { role?: RoleView; onCancel: () => void; onSaved: (id: string) => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(role?.permissions ?? []);
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();

  const send = (event: FormEvent) => {
    event.preventDefault();
    setProblem("");
    start(async () => {
      const result = await saveRoleAction(role?.id ?? null, { name, permissions: chosen });
      if (result.ok) onSaved(result.id);
      else setProblem(result.problem);
    });
  };

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      <Field label="Role name" value={name} maxLength={48} autoComplete="off" onChange={(e) => setName(e.target.value)} error={problem === "name" || problem === "duplicate" ? PROBLEMS[problem] : undefined} />
      {role ? (
        <>
          <p className="type-label">Changes apply on the next action. Another role may still grant the same permission.</p>
          <h3 className="font-semibold">Affected staff</h3>
          <StaffNames role={role} />
        </>
      ) : (
        <p className="type-label">A new role starts with no permissions. Protected roles and decisions reserved for one role are not offered.</p>
      )}
      {GRANTABLE_GROUPS.map((group) => (
        <fieldset key={group.code} className="rounded-control border border-parchment p-3">
          <legend className="type-label px-1 font-semibold">{group.name}</legend>
          <p className="type-label text-muted">Scope: {group.scope}</p>
          {group.permissions.map((p) => (
            <label key={p.code} className="type-label flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-4 accent-madder"
                checked={chosen.includes(p.code)}
                onChange={(e) => setChosen((all) => (e.target.checked ? [...all, p.code] : all.filter((c) => c !== p.code)))}
              />
              {p.label}
            </label>
          ))}
        </fieldset>
      ))}
      {problem && problem !== "name" && problem !== "duplicate" ? <Alert>{PROBLEMS[problem]}</Alert> : null}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" pending={pending} pendingLabel="Saving…">
          {role ? "Save changes" : "Create role"}
        </Button>
      </div>
    </form>
  );
}

function RetireForm({ role, roles, onCancel, onRetired }: { role: RoleView; roles: RoleView[]; onCancel: () => void; onRetired: () => void }) {
  const [choice, setChoice] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!choice) return setProblem("replacement");
    setProblem("");
    start(async () => {
      const result = await retireRoleAction(role.id, { replacementId: choice === "remove" ? null : choice, affected: role.staff.map((s) => s.id) });
      if (result.ok) onRetired();
      else {
        setProblem(result.problem);
        // The list was refreshed by the action; ask for the decision again.
        setChoice("");
      }
    });
  };

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      <h3 className="font-semibold">Affected staff</h3>
      <StaffNames role={role} />
      <label className="type-label flex flex-col gap-2 font-medium">
        Assignment decision
        <select value={choice} onChange={(e) => setChoice(e.target.value)} className={control}>
          <option value="">Choose an action</option>
          <option value="remove">Remove this role without replacing it</option>
          {roles
            .filter((r) => r.assignable && r.id !== role.id)
            .map((r) => (
              <option key={r.id} value={r.id}>
                Reassign to {r.name}
              </option>
            ))}
        </select>
      </label>
      <p className="type-label">Other roles stay. Staff left with no role lose business access. A retired role cannot be assigned again.</p>
      {problem ? <Alert>{PROBLEMS[problem]}</Alert> : null}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" pending={pending} pendingLabel="Retiring…">
          Retire role
        </Button>
      </div>
    </form>
  );
}

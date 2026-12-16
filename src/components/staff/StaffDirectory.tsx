"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createStaffAction, sendLinkAction, setStaffRolesAction, setStaffStatusAction, setStaffWeaverAction, updateStaffAction } from "@/modules/access/actions";
import { ROLE_CODES } from "@/modules/access/permissions";
import { effectiveAccess } from "@/modules/access/policy";
import type { RoleView } from "@/modules/access/roles";
import type { Directory, DirectoryQuery, MakerOption, StaffRow } from "@/modules/access/staff";
import { AccessList } from "./AccessList";
import { Dialog } from "./Dialog";
import { PROTECTED_NOTE } from "./notes";
import { Alert, Avatar, control, Note, PageHeading, Pager, Panel, Pill, td, textButton, th } from "./ui";

const PROBLEMS: Record<string, string> = {
  name: "Enter a name of up to 64 characters.",
  email: "Enter a valid email address.",
  duplicate: "This email already belongs to a staff account.",
  protected: "This account is protected and cannot be changed here.",
  missing: "That staff account no longer exists.",
  role: "One of those roles can no longer be assigned. Close this window and choose again.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
  ineligible: "Give this account the Artisan / Weaver role before linking a maker profile.",
  maker: "That maker profile no longer exists. Choose again.",
  taken: "That maker profile already has another login.",
};

const MAIL_SENT = "A set-password message was placed in the Mail Outbox.";
const MAIL_FAILED = "The set-password message could not be sent. Open the account and send it again.";

const statusPill = (status: StaffRow["status"]) => (status === "ACTIVE" ? <Pill>● Active</Pill> : <Pill tone="off">● Inactive</Pill>);
const roleNames = (row: StaffRow) => row.roles.map((r) => r.name).join(", ") || "No roles";

type Props = { directory: Directory; roles: RoleView[]; makers: MakerOption[]; selected: StaffRow | null; pageSize: number };

export function StaffDirectory({ directory, roles, makers, selected, pageSize }: Props) {
  const router = useRouter();
  const path = usePathname();
  const { query, rows, total, page, pages } = directory;
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(query.q);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);

  // Filters and the open record live in the address, so they survive a reload and the back button.
  const go = (changes: Partial<DirectoryQuery> & { staff?: string }) => {
    // Any move cancels a search still waiting to be sent, or it would undo this one a moment later.
    clearTimeout(debounce.current);
    const next = { ...query, q: search, page: 1, staff: selected?.id ?? "", ...changes };
    const params = new URLSearchParams(Object.entries(next).flatMap(([k, v]) => (v && !(k === "page" && v === 1) && !(k === "sort" && v === "asc") ? [[k, String(v)]] : [])));
    router.replace(params.size ? `${path}?${params}` : path, { scroll: false });
  };
  const open = (staff: string) => go({ page: search === query.q ? page : 1, staff });
  const filtered = Boolean(query.q || query.role || query.status);

  return (
    <>
      <PageHeading
        title="Staff accounts"
        action={
          <Button variant="accent" onClick={() => setAdding(true)}>
            ＋ Add staff account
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
            aria-label="Search by name, email or ID"
            placeholder="Search by name, email or ID"
            value={search}
            maxLength={100}
            onChange={(e) => {
              const q = e.target.value;
              setSearch(q);
              clearTimeout(debounce.current);
              debounce.current = setTimeout(() => go({ q }), 300);
            }}
            className={`${control} min-w-56 flex-1`}
          />
          <select aria-label="Role" value={query.role} onChange={(e) => go({ role: e.target.value })} className={`${control} max-w-full`}>
            <option value="">All roles</option>
            {roles
              .filter((r) => r.assignable || r.code === "access_admin")
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            <option value="none">No roles</option>
          </select>
          <select aria-label="Status" value={query.status} onChange={(e) => go({ status: e.target.value as DirectoryQuery["status"] })} className={control}>
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DEACTIVATED">Inactive</option>
          </select>
        </div>

        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">Staff accounts</caption>
            <thead className="bg-sage">
              <tr>
                <th scope="col" className={th} aria-sort={query.sort === "asc" ? "ascending" : "descending"}>
                  <button type="button" className="min-h-8 font-semibold uppercase tracking-wider" onClick={() => go({ sort: query.sort === "asc" ? "desc" : "asc" })}>
                    Name {query.sort === "asc" ? "↑" : "↓"}
                  </button>
                </th>
                <th scope="col" className={th}>Staff ID</th>
                <th scope="col" className={th}>Assigned roles</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-parchment hover:bg-sage/40">
                  <td className={td}>
                    <button type="button" onClick={() => open(row.id)} className="flex min-h-11 items-center gap-3 text-left">
                      <Avatar name={row.name} />
                      <span>
                        <span className="block font-semibold">{row.name}</span>
                        <span className="block break-all text-muted">{row.email}</span>
                      </span>
                    </button>
                  </td>
                  <td className={`${td} whitespace-nowrap text-muted`} title={row.id}>
                    {row.id.slice(0, 8)}
                  </td>
                  <td className={td}>{roleNames(row)}</td>
                  <td className={td}>{statusPill(row.status)}</td>
                  <td className={td}>
                    <button type="button" aria-label={`Manage ${row.name}`} onClick={() => open(row.id)} className="size-11 rounded-control hover:bg-sage">
                      •••
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {total ? (
          <Pager page={page} pages={pages} total={total} size={pageSize} onPage={(n) => go({ page: n })} />
        ) : (
          <div className="flex flex-wrap items-center gap-4 p-4">
            <p className="type-label">No matching records.</p>
            {filtered ? (
              <button
                type="button"
                className={textButton}
                onClick={() => {
                  setSearch("");
                  go({ q: "", role: "", status: "" });
                }}
              >
                Clear filters
              </button>
            ) : null}
          </div>
        )}
      </Panel>

      {adding ? (
        <Dialog title="Add staff account" onClose={() => setAdding(false)}>
          <DetailsForm
            submit="Create account"
            note="A single-use set-password link is sent to the Mail Outbox and expires in 30 minutes. Assign roles after creating the account."
            onCancel={() => setAdding(false)}
            save={createStaffAction}
            onSaved={(id, mail) => {
              setAdding(false);
              setNotice(mail === "failed" ? `Account created. ${MAIL_FAILED}` : `Account created. ${MAIL_SENT}`);
              open(id);
            }}
            onExisting={(id) => {
              setAdding(false);
              open(id);
            }}
          />
        </Dialog>
      ) : null}

      {selected ? (
        <StaffDialog key={selected.id} staff={selected} roles={roles} makers={makers} onClose={() => open("")} onExisting={open} onNotice={setNotice} />
      ) : null}
    </>
  );
}

type DetailsFormProps = {
  initial?: { name: string; email: string };
  submit: string;
  note: string;
  onCancel: () => void;
  save: (details: { name: string; email: string }) => ReturnType<typeof createStaffAction>;
  onSaved: (id: string, mail?: "sent" | "failed") => void;
  onExisting: (id: string) => void;
};

/** Name and email. What was typed stays on screen when saving fails. */
function DetailsForm({ initial, submit, note, onCancel, save, onSaved, onExisting }: DetailsFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [failure, setFailure] = useState<{ problem: string; existingId?: string } | null>(null);
  const [pending, start] = useTransition();

  const send = (event: FormEvent) => {
    event.preventDefault();
    setFailure(null);
    start(async () => {
      const result = await save({ name, email });
      if (result.ok) onSaved(result.id, result.mail);
      else setFailure({ problem: result.problem, existingId: "existingId" in result ? result.existingId : undefined });
    });
  };

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      <Field label="Full name" value={name} maxLength={64} autoComplete="off" onChange={(e) => setName(e.target.value)} error={failure?.problem === "name" ? PROBLEMS.name : undefined} />
      <Field label="Staff email" type="email" value={email} maxLength={254} autoComplete="off" onChange={(e) => setEmail(e.target.value)} error={failure?.problem === "email" ? PROBLEMS.email : undefined} />
      <p className="type-label text-muted">{note}</p>
      {failure && failure.problem !== "name" && failure.problem !== "email" ? (
        <Alert>
          {PROBLEMS[failure.problem]}{" "}
          {failure.existingId ? (
            <button type="button" className={textButton} onClick={() => onExisting(failure.existingId!)}>
              View existing account
            </button>
          ) : null}
        </Alert>
      ) : null}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" pending={pending} pendingLabel="Saving…">
          {submit}
        </Button>
      </div>
    </form>
  );
}

type View = "detail" | "edit" | "roles" | "link" | "status" | "maker";

function StaffDialog({ staff, roles, makers, onClose, onExisting, onNotice }: { staff: StaffRow; roles: RoleView[]; makers: MakerOption[]; onClose: () => void; onExisting: (id: string) => void; onNotice: (text: string) => void }) {
  const [view, setView] = useState<View>("detail");
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const active = staff.status === "ACTIVE";
  const held = (ids: string[]) => roles.filter((r) => ids.includes(r.id));
  const current = staff.roles.map((r) => r.id);
  const [maker, setMaker] = useState("");
  const isArtisan = staff.roles.some((r) => r.code === ROLE_CODES.artisan);
  const linked = makers.find((m) => m.id === staff.weaverId);

  const show = (next: View) => {
    setError("");
    if (next === "roles") setChosen(current);
    if (next === "maker") setMaker(staff.weaverId ?? "");
    setView(next);
  };
  const run = (work: () => Promise<{ ok: true; mail?: "sent" | "failed" } | { ok: false; problem: string }>, done: (mail?: string) => string) => {
    setError("");
    start(async () => {
      const result = await work();
      if (!result.ok) return setError(PROBLEMS[result.problem]);
      onNotice(done(result.mail));
      setView("detail");
    });
  };

  const title = { detail: staff.name, edit: "Edit staff details", roles: "Manage roles", link: "Send set-password link", maker: "Link maker profile", status: active ? "Deactivate account" : "Reactivate account" }[view];
  const actions = (label: string, onConfirm: () => void) => (
    <div className="flex justify-end gap-3">
      <Button variant="secondary" onClick={() => show("detail")}>
        Cancel
      </Button>
      <Button variant="accent" pending={pending} pendingLabel="Saving…" onClick={onConfirm}>
        {label}
      </Button>
    </div>
  );

  return (
    <Dialog title={title} onClose={onClose}>
      {view !== "detail" ? (
        <p className="type-label text-muted">
          {staff.name} · {staff.email}
        </p>
      ) : null}

      {view === "detail" ? (
        <>
          <p className="type-label text-muted">
            {staff.email}
            <br />
            Staff ID {staff.id}
          </p>
          <div>{statusPill(staff.status)}</div>
          <h3 className="font-semibold">Assigned roles</h3>
          <p className="type-label">{roleNames(staff)}</p>
          {staff.isAdministrator ? (
            <Note>{PROTECTED_NOTE}</Note>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => show("edit")}>
                Edit details
              </Button>
              <Button variant="secondary" onClick={() => show("roles")}>
                Manage roles
              </Button>
              {active ? (
                <Button variant="secondary" onClick={() => show("link")}>
                  Send set-password link
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => show("status")}>
                {active ? "Deactivate account" : "Reactivate account"}
              </Button>
            </div>
          )}
          {isArtisan || linked ? (
            <>
              <h3 className="font-semibold">Maker profile</h3>
              <p className="type-label">{linked ? `${linked.name} · ${linked.code}` : "Not linked. This login can see no maker records."}</p>
              <div>
                <Button variant="secondary" onClick={() => show("maker")}>
                  {linked ? "Change maker profile" : "Link maker profile"}
                </Button>
              </div>
            </>
          ) : null}
          <h3 className="font-semibold">Effective permissions</h3>
          {active ? (
            <AccessList access={effectiveAccess(held(current))} />
          ) : (
            <p className="type-label">Access is suspended. Reactivation restores only what the current roles allow.</p>
          )}
        </>
      ) : null}

      {view === "edit" ? (
        <DetailsForm
          initial={staff}
          submit="Save changes"
          note="Assigned roles stay unchanged. Changing the email cancels any link already sent."
          onCancel={() => show("detail")}
          save={(details) => updateStaffAction(staff.id, details)}
          onSaved={() => {
            onNotice("Details saved.");
            setView("detail");
          }}
          onExisting={onExisting}
        />
      ) : null}

      {view === "roles" ? (
        <>
          <p className="type-label">Only human business roles are listed. Administrator, shopper, AI and Mail Outbox access cannot be given to staff.</p>
          <fieldset className="flex flex-col">
            <legend className="sr-only">Roles</legend>
            {roles
              .filter((r) => r.assignable)
              .map((r) => (
                <label key={r.id} className="type-label flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-4 accent-madder"
                    checked={chosen.includes(r.id)}
                    onChange={(e) => setChosen((ids) => (e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id)))}
                  />
                  {r.name}
                </label>
              ))}
          </fieldset>
          {current.length && !chosen.length ? <Alert>This removes the last role. {staff.name} will have no business access. The account and history are kept.</Alert> : null}
          <h3 className="font-semibold">Permissions after saving</h3>
          <AccessList access={effectiveAccess(held(chosen))} />
          {error ? <Alert>{error}</Alert> : null}
          {actions("Save roles", () => run(() => setStaffRolesAction(staff.id, chosen), () => "Roles saved."))}
        </>
      ) : null}

      {view === "maker" ? (
        <>
          <Note>Linking gives this login one existing profile. Its products, jobs and earnings stay as they are. Deactivating the account only ends sign-in.</Note>
          <label className="type-label flex flex-col gap-2 font-medium">
            Maker profile
            <select value={maker} onChange={(e) => setMaker(e.target.value)} className={`${control} font-normal`}>
              <option value="">No maker profile</option>
              {makers.map((m) => {
                const other = m.linkedTo !== null && m.linkedTo !== staff.id;
                return (
                  <option key={m.id} value={m.id} disabled={other}>
                    {m.name} · {m.code}
                    {other ? " (has a login)" : ""}
                  </option>
                );
              })}
            </select>
          </label>
          {error ? <Alert>{error}</Alert> : null}
          {actions("Save link", () => run(() => setStaffWeaverAction(staff.id, maker || null), () => (maker ? "Maker profile linked." : "Maker link removed.")))}
        </>
      ) : null}

      {view === "link" ? (
        <>
          <Note>The single-use link expires in 30 minutes and cancels earlier links. You will not see the link or the password.</Note>
          {error ? <Alert>{error}</Alert> : null}
          {actions("Send link", () => run(() => sendLinkAction(staff.id), (mail) => (mail === "failed" ? MAIL_FAILED : MAIL_SENT)))}
        </>
      ) : null}

      {view === "status" ? (
        <>
          <Note>
            {active
              ? "Sign-in is blocked and any open session stops working at once. Roles and work records are kept."
              : `Access resumes with these roles only: ${roleNames(staff)}.`}
          </Note>
          {error ? <Alert>{error}</Alert> : null}
          {actions(active ? "Deactivate account" : "Reactivate account", () =>
            run(
              () => setStaffStatusAction(staff.id, active ? "DEACTIVATED" : "ACTIVE"),
              () => (active ? "Account deactivated." : "Account reactivated."),
            ),
          )}
        </>
      ) : null}
    </Dialog>
  );
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { formatInr } from "@/lib/money";
import { adjustPointsAction, memberStatementAction, runGiftWorkAction, saveMemberAccessAction } from "@/modules/marketing/actions";
import type { GiftRow, listMembers, memberAccess, MemberStatement } from "@/modules/marketing/members";
import { ProductPicker } from "../catalog/shared";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import type { ActionNotice } from "./types";
import { Check, day, PROBLEMS, Select, Status, toggle, useRun } from "./shared";

type Props = Awaited<ReturnType<typeof listMembers>> & {
  filter: { search: string; tier: string };
  gifts: GiftRow[];
  access: Awaited<ReturnType<typeof memberAccess>>;
};

const TIER = { SILVER: "Silver", GOLD: "Gold", PLATINUM: "Platinum" } as const;

export function MemberDirectory({ counts, rows, page, pages, total, filter, gifts, access }: Props) {
  const [open, setOpen] = useState<"gifts" | "access" | null>(null);
  const [statement, setStatement] = useState<MemberStatement | null>(null);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const done = (text: string) => {
    setNotice(text);
    setOpen(null);
  };
  const show = (membershipId: string) =>
    startTransition(async () => {
      setProblem("");
      const result = await memberStatementAction(membershipId);
      if (result && "entries" in result) setStatement(result);
      else setProblem(PROBLEMS[result?.problem ?? "server"]);
    });
  const href = (n: number) => `?${new URLSearchParams({ q: filter.search, tier: filter.tier, page: String(n) })}`;

  return (
    <>
      <PageHeading
        title="Members & points"
        action={
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setOpen("gifts")}>
              Gift coupons
            </Button>
            <Button variant="secondary" onClick={() => setOpen("access")}>
              Member-only access
            </Button>
          </div>
        }
      />
      <Status notice={notice} />
      {problem ? <Alert>{problem}</Alert> : null}
      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        {counts.map((c) => (
          <div key={c.tier} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{TIER[c.tier]} members</dt>
            <dd className="type-page-title text-peacock">{c.count}</dd>
          </div>
        ))}
      </dl>
      <Panel>
        <form method="get" className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search name or member ID" name="q" type="search" defaultValue={filter.search} />
          <Select label="Tier" name="tier" defaultValue={filter.tier} options={[{ value: "", label: "All tiers" }, ...Object.entries(TIER).map(([value, label]) => ({ value, label }))]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No members match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Members</caption>
              <thead className="bg-sage">
                <tr>
                  {["Member", "Tier", "Spend this year", "Points"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="border-t border-parchment">
                    <td className={td}>
                      <span className="block font-semibold">{m.name}</span>
                      <span className="block text-muted">{m.code}</span>
                    </td>
                    <td className={td}>
                      <Pill>{TIER[m.tier]}</Pill>
                    </td>
                    <td className={td}>{formatInr(m.spendPaise)}</td>
                    <td className={td}>{m.points}</td>
                    <td className={`${td} text-right`}>
                      <button type="button" className={textButton} aria-label={`Statement for ${m.name}`} disabled={pending} onClick={() => show(m.id)}>
                        Statement
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav aria-label="Pages" className="type-label flex items-center justify-between px-4 py-3">
          <span className="text-muted">
            {total} members · page {page} of {pages}
          </span>
          <span className="flex gap-4">
            {page > 1 ? <Link href={href(page - 1)}>Previous</Link> : null}
            {page < pages ? <Link href={href(page + 1)}>Next</Link> : null}
          </span>
        </nav>
      </Panel>
      {statement ? <Statement key={statement.entries.length} statement={statement} onClose={() => setStatement(null)} onDone={() => show(statement.membershipId)} /> : null}
      {open === "gifts" ? <Gifts gifts={gifts} onClose={() => setOpen(null)} onDone={done} /> : null}
      {open === "access" ? <Access access={access} onClose={() => setOpen(null)} onDone={done} /> : null}
    </>
  );
}

function Statement({ statement: s, onClose, onDone }: { statement: MemberStatement; onClose: () => void; onDone: () => void }) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [op, setOp] = useState("credit");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const { problem, pending, run } = useRun(onDone);
  return (
    <Dialog title={s.name} onClose={onClose}>
      <p className="type-label">
        <Pill>{TIER[s.progress.tier]}</Pill> {formatInr(s.spendPaise)} this year · {s.progress.next ? `${formatInr(s.progress.remainingPaise)} to ${TIER[s.progress.next]}` : "Highest tier"}
      </p>
      <Note>
        {s.balance} points · {formatInr(Math.max(0, s.balance) * s.pointValuePaise)} available
      </Note>
      {s.entries.length === 0 ? (
        <p className="type-label text-muted">No points activity yet.</p>
      ) : (
        <div className="max-h-64 overflow-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">Points statement</caption>
            <thead className="bg-sage">
              <tr>
                {["Date", "Entry", "Change", "Balance"].map((h) => (
                  <th key={h} scope="col" className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.entries.map((e) => (
                <tr key={e.id} className="border-t border-parchment">
                  <td className={td}>{day(e.at)}</td>
                  <td className={td}>
                    {e.kind.charAt(0) + e.kind.slice(1).toLowerCase()}
                    <span className="block text-muted">{[e.orderNumber ? `Order ${e.orderNumber}` : null, e.reason, e.by].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className={td}>{e.points > 0 ? `+${e.points}` : e.points}</td>
                  <td className={td}>{e.balance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3 className="font-semibold">Adjust points</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Action" options={[{ value: "credit", label: "Credit" }, { value: "debit", label: "Debit" }]} value={op} onChange={(e) => setOp(e.target.value)} />
        <Field label="Whole points" type="number" min={1} value={points} onChange={(e) => setPoints(e.target.value)} />
      </div>
      <Field label="Reason (required)" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button
        variant="accent"
        disabled={!points || !reason.trim()}
        pending={pending}
        pendingLabel="Recording…"
        onClick={() => run(() => adjustPointsAction({ requestId, membershipId: s.membershipId, op, points: Number(points), reason, expectedBalance: s.balance }), "Recorded.")}
      >
        Record adjustment
      </Button>
    </Dialog>
  );
}

function Gifts({ gifts, onClose, onDone }: { gifts: GiftRow[]; onClose: () => void; onDone: ActionNotice }) {
  const [pending, startTransition] = useTransition();
  const issue = () =>
    startTransition(async () => {
      const result = await runGiftWorkAction();
      onDone("coupons" in result ? `${result.coupons} coupons issued, ${result.reminders} reminders sent.` : PROBLEMS[result.problem]);
    });
  return (
    <Dialog title="Platinum gift coupons" onClose={onClose}>
      <p className="type-label text-muted">One per member each year, issued on the Diwali date in Loyalty rules, or as soon as a member reaches Platinum after it. No cash value.</p>
      {gifts.length === 0 ? <p className="type-label">No coupons have been issued yet.</p> : null}
      <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto">
        {gifts.map((g) => (
          <li key={g.id} className="type-label rounded-panel border border-parchment p-3">
            <p className="font-semibold">
              {g.member} · {g.code} · {g.year}
            </p>
            <p>
              {formatInr(g.balancePaise)} left of {formatInr(g.valuePaise)} · valid until {day(`${g.expiresOn}T12:00:00+05:30`)}
            </p>
            <ul className="text-muted">
              {g.entries.map((e) => (
                <li key={e.id}>
                  {day(e.at)} · {e.kind} {formatInr(e.amountPaise)} · balance {formatInr(e.balancePaise)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <Button variant="accent" pending={pending} pendingLabel="Checking…" onClick={issue}>
        Issue coupons now due
      </Button>
    </Dialog>
  );
}

const change = (before: string[], after: string[]) => ({ restrict: after.filter((id) => !before.includes(id)), open: before.filter((id) => !after.includes(id)) });

function Access({ access, onClose, onDone }: { access: Props["access"]; onClose: () => void; onDone: ActionNotice }) {
  const [startCollections] = useState(() => access.collections.filter((c) => c.memberOnly).map((c) => c.id));
  const [startProducts] = useState(() => access.products.filter((p) => p.memberOnly).map((p) => p.id));
  const [collections, setCollections] = useState(startCollections);
  const [products, setProducts] = useState(startProducts);
  const { problem, pending, run } = useRun(onDone);
  return (
    <Dialog title="Member-only access" onClose={onClose}>
      <Note>Guests and shoppers who have not joined cannot see or buy a member-only product. A member-only collection hides the collection; its products stay as they are.</Note>
      <fieldset>
        <legend className="type-label font-semibold">Collections</legend>
        {access.collections.map((c) => (
          <Check key={c.id} label={c.name} checked={collections.includes(c.id)} onChange={(on) => setCollections(toggle(collections, c.id, on))} />
        ))}
      </fieldset>
      <ProductPicker legend="Products" products={access.products} chosen={products} onChange={setProducts} />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button
        variant="accent"
        pending={pending}
        pendingLabel="Saving…"
        onClick={() => run(() => saveMemberAccessAction({ collections: change(startCollections, collections), products: change(startProducts, products) }), "Member access updated.")}
      >
        Save
      </Button>
    </Dialog>
  );
}

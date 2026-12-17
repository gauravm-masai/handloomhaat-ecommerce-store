"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createCampaignAction, stopCampaignAction } from "@/modules/marketing/actions";
import type { CampaignChoices, CampaignRow } from "@/modules/marketing/campaigns";
import { audienceColumns, audienceLabel, AUDIENCES, persona, PERSONAS, type AudienceKey } from "@/modules/marketing/rules";
import { audienceReason } from "@/modules/offers/rules";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import { Check, Select, Status, toggle, useRun } from "./shared";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

type Open = { type: "new" } | { type: "preview" | "deactivate" | "delete"; row: CampaignRow } | null;

export function CampaignDirectory({ rows, choices }: { rows: CampaignRow[]; choices: CampaignChoices }) {
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState("");
  const done = (text: string) => {
    setNotice(text);
    setOpen(null);
  };
  const close = () => setOpen(null);

  return (
    <>
      <PageHeading
        title="Campaigns"
        action={
          <Button variant="accent" onClick={() => setOpen({ type: "new" })}>
            ＋ New campaign
          </Button>
        }
      />
      <Status notice={notice} />
      <Panel>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">There are no campaigns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Campaigns</caption>
              <thead className="bg-sage">
                <tr>
                  {["Campaign", "Audience", "Status", "Actions"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-parchment">
                    <td className={td}>
                      <button type="button" className={textButton} onClick={() => setOpen({ type: "preview", row })}>
                        {row.name}
                      </button>
                      <span className="block text-muted">
                        {count(row.placements.length, "placement")} · {count(row.offers.length, "offer")}
                      </span>
                    </td>
                    <td className={td}>{audienceLabel(row.audience)}</td>
                    <td className={td}>
                      <Pill tone={row.live ? "plain" : "off"}>{row.live ? "Live" : "Inactive"}</Pill>
                    </td>
                    <td className={td}>
                      <div className="flex gap-4">
                        {row.live ? (
                          <button type="button" className={textButton} aria-label={`Deactivate ${row.name}`} onClick={() => setOpen({ type: "deactivate", row })}>
                            Deactivate
                          </button>
                        ) : null}
                        <button type="button" className={textButton} aria-label={`Delete ${row.name}`} onClick={() => setOpen({ type: "delete", row })}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="type-label mt-4 text-muted">A new campaign is reviewed, as each audience would see it, before it goes live. Select a campaign to check it again later.</p>
      {open?.type === "new" ? <CampaignForm choices={choices} onClose={close} onDone={done} /> : null}
      {open?.type === "preview" ? <Preview row={open.row} onClose={close} /> : null}
      {open?.type === "deactivate" || open?.type === "delete" ? <Stop row={open.row} remove={open.type === "delete"} onClose={close} onDone={done} /> : null}
    </>
  );
}

function CampaignForm({ choices, onClose, onDone }: { choices: CampaignChoices; onClose: () => void; onDone: (notice: string) => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [audience, setAudience] = useState<AudienceKey>("EVERYONE");
  const [placements, setPlacements] = useState<string[]>([]);
  const [offerIds, setOfferIds] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const { problem, pending, run } = useRun(onDone);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!reviewing) return setReviewing(true);
    run(() => createCampaignAction({ id, name, audience, placements, offerIds }), "Campaign is live.");
  };
  if (reviewing) {
    return (
      <Dialog title={`Review: ${name.trim()}`} onClose={onClose}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Seen
            audience={audience}
            placements={choices.placements.filter((p) => placements.includes(p.key))}
            offers={choices.offers.filter((o) => offerIds.includes(o.id)).map((o) => ({ id: o.id, name: o.name, code: o.code, audience }))}
          />
          <Note>Going live is final: the campaign shows at once, it cannot be switched on again once deactivated, and the messages go to the Mail Outbox now.</Note>
          {problem ? <Alert>{problem}</Alert> : null}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setReviewing(false)}>
              Back to editing
            </Button>
            <Button type="submit" variant="accent" pending={pending} pendingLabel="Saving…">
              Go live
            </Button>
          </div>
        </form>
      </Dialog>
    );
  }
  return (
    <Dialog title="New campaign" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Campaign name" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
        <Select label="Audience" options={AUDIENCES} value={audience} onChange={(e) => setAudience(e.target.value as AudienceKey)} />
        <fieldset>
          <legend className="type-label font-semibold">Placements</legend>
          <div className="max-h-48 overflow-y-auto">
            {choices.placements.map((p) => (
              <Check key={p.key} label={`${p.title} · ${p.kindLabel}`} checked={placements.includes(p.key)} onChange={(on) => setPlacements(toggle(placements, p.key, on))} />
            ))}
          </div>
          {choices.placements.length === 0 ? <p className="type-label text-muted">No published placement is free.</p> : null}
        </fieldset>
        <fieldset>
          <legend className="type-label font-semibold">Offers (optional)</legend>
          {choices.offers.map((o) => (
            <Check key={o.id} label={`${o.name} · ${o.code ?? "Automatic"}`} checked={offerIds.includes(o.id)} onChange={(on) => setOfferIds(toggle(offerIds, o.id, on))} />
          ))}
          {choices.offers.length === 0 ? <p className="type-label text-muted">No independent published offer is available.</p> : null}
        </fieldset>
        <Note>Nothing goes live yet. You will review what each audience sees first.</Note>
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" disabled={!name.trim()} pending={pending} pendingLabel="Saving…">
            Review
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

type Shown = { audience: AudienceKey; off?: boolean; placements: { key: string; title: string; kindLabel: string }[]; offers: { id: string; name: string; code: string | null; audience: AudienceKey }[] };

/** What a chosen shopper would see from a campaign: only what is inside each item's audience. */
function Seen({ audience, off = false, placements, offers }: Shown) {
  const [who, setWho] = useState<string>("guest");
  const viewer = persona(who);
  const inside = (key: AudienceKey) => {
    const c = audienceColumns(key);
    return audienceReason(c.audience, c.minTier, viewer) === null;
  };
  const shownOffers = offers.filter((o) => inside(o.audience));
  return (
    <>
      <Select label="Preview as" options={PERSONAS} value={who} onChange={(e) => setWho(e.target.value)} />
      {off || !inside(audience) || (placements.length === 0 && shownOffers.length === 0) ? (
        <Note>No campaign content is visible to this shopper.</Note>
      ) : (
        <ul className="flex flex-col gap-2">
          {placements.map((p) => (
            <li key={p.key} className="type-label rounded-control border border-parchment p-3">
              {p.title} · {p.kindLabel}
            </li>
          ))}
          {shownOffers.map((o) => (
            <li key={o.id} className="type-label rounded-control border border-parchment p-3">
              Offer: {o.name} · {o.code ?? "Automatic"}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Preview({ row, onClose }: { row: CampaignRow; onClose: () => void }) {
  return (
    <Dialog title={row.name} onClose={onClose}>
      <Seen audience={row.audience} off={!row.live} placements={row.placements} offers={row.offers.filter((o) => o.live)} />
    </Dialog>
  );
}

function Stop({ row, remove, onClose, onDone }: { row: CampaignRow; remove: boolean; onClose: () => void; onDone: (notice: string) => void }) {
  const { problem, pending, run } = useRun(onDone);
  return (
    <Dialog title={remove ? "Delete campaign?" : "Deactivate campaign?"} onClose={onClose}>
      <p className="type-body font-semibold">{row.name}</p>
      <Note>
        {remove ? "This removes the campaign from management. Past orders and reports are kept." : "The campaign stays in the list as inactive and cannot be switched on again."} Its placements are hidden and its linked offers
        stop working.
      </Note>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="accent" pending={pending} pendingLabel="Working…" onClick={() => run(() => stopCampaignAction(row.id, remove), remove ? "Campaign deleted." : "Campaign deactivated.")}>
          {remove ? "Delete" : "Deactivate"}
        </Button>
      </div>
    </Dialog>
  );
}

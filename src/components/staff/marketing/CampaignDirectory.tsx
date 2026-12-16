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
                        {row.placements.length} placements · {row.offers.length} offers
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
      <p className="type-label mt-4 text-muted">Campaigns go live as soon as they are created. Select a campaign to check what each audience can see.</p>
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
  const { problem, pending, run } = useRun(onDone);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => createCampaignAction({ id, name, audience, placements, offerIds }), "Campaign is live.");
  };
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
        <Note>The campaign goes live immediately for the chosen audience. Its placements and offers are then shown only to that audience.</Note>
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" disabled={!name.trim()} pending={pending} pendingLabel="Saving…">
            Create & go live
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Preview({ row, onClose }: { row: CampaignRow; onClose: () => void }) {
  const [who, setWho] = useState<string>("guest");
  const viewer = persona(who);
  const inside = (key: AudienceKey) => {
    const c = audienceColumns(key);
    return audienceReason(c.audience, c.minTier, viewer) === null;
  };
  const visible = row.live && inside(row.audience);
  const offers = row.offers.filter((o) => o.live && inside(o.audience));
  return (
    <Dialog title={row.name} onClose={onClose}>
      <Select label="Preview as" options={PERSONAS} value={who} onChange={(e) => setWho(e.target.value)} />
      {!visible || (row.placements.length === 0 && offers.length === 0) ? (
        <Note>No campaign content is visible to this shopper.</Note>
      ) : (
        <ul className="flex flex-col gap-2">
          {row.placements.map((p) => (
            <li key={p.key} className="type-label rounded-control border border-parchment p-3">
              {p.title} · {p.kindLabel}
            </li>
          ))}
          {offers.map((o) => (
            <li key={o.id} className="type-label rounded-control border border-parchment p-3">
              Offer: {o.name} · {o.code ?? "Automatic"}
            </li>
          ))}
        </ul>
      )}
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

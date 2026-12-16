"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { saveRulesAction } from "@/modules/marketing/actions";
import { RULE_LABELS, type RulesInput } from "@/modules/marketing/rules";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading } from "../ui";
import { Status, TextArea, useRun } from "./shared";

const FIELDS = Object.keys(RULE_LABELS) as (keyof RulesInput)[];
const asText = (rules: RulesInput) => Object.fromEntries(FIELDS.map((f) => [f, String(rules[f])])) as Record<keyof RulesInput, string>;

export function RulesForm({ rules }: { rules: RulesInput }) {
  const [f, setForm] = useState(() => asText(rules));
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState("");
  const [notice, setNotice] = useState("");
  const { problem, setProblem, pending, run } = useRun((text) => {
    setNotice(text);
    setConfirming(false);
    setSummary("");
  });
  const typed = Object.fromEntries(FIELDS.map((k) => [k, k === "diwaliDate" ? f[k] : Number(f[k])]));
  const changed = FIELDS.filter((k) => f[k] !== String(rules[k]));

  return (
    <>
      <PageHeading title="Loyalty rules" />
      <Status notice={notice} />
      <form
        className="max-w-3xl rounded-panel border border-parchment p-6"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem("");
          setNotice("");
          setConfirming(true);
        }}
      >
        <p className="type-body mb-4">Members join at Silver. Spend resets on 1 January; unexpired points and history carry forward. Points already earned keep their expiry, and coupons already issued keep their terms.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((k) => (
            <Field key={k} label={RULE_LABELS[k]} type={k === "diwaliDate" ? "date" : "number"} min={1} required value={f[k]} onChange={(e) => setForm({ ...f, [k]: e.target.value })} />
          ))}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setForm(asText(rules))}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" disabled={changed.length === 0}>
            Review changes
          </Button>
        </div>
      </form>
      {confirming ? (
        <Dialog title="Change the programme?" onClose={() => setConfirming(false)}>
          <ul className="type-label list-disc pl-5">
            {changed.map((k) => (
              <li key={k}>
                {RULE_LABELS[k]}: {String(rules[k])} → {f[k]}
              </li>
            ))}
          </ul>
          <Note>Shoppers see the new terms in their account at once. A new threshold also changes current tiers.</Note>
          <TextArea label="Change summary (required)" value={summary} maxLength={500} onChange={(e) => setSummary(e.target.value)} />
          {problem ? <Alert>{problem}</Alert> : null}
          <Button variant="accent" disabled={!summary.trim()} pending={pending} pendingLabel="Saving…" onClick={() => run(() => saveRulesAction(typed, rules, summary), "Loyalty rules saved.")}>
            Save rules
          </Button>
        </Dialog>
      ) : null}
    </>
  );
}

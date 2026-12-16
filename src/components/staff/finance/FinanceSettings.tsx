"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { includedTaxPaise } from "@/modules/checkout/tax";
import { saveFinanceSettingsAction } from "@/modules/finance/actions";
import { FINANCE_FIELDS, storedValue, type FinanceValues } from "@/modules/finance/settings-fields";
import { quote, type PricingPolicy } from "@/modules/pricing/quote";
import { Alert, control, Note, PageHeading, Panel, td, th } from "../ui";

/** Sample saree prices for the preview, in paise. */
const SAMPLES = [118_000, 1_000_000];

const asText = (values: FinanceValues) => Object.fromEntries(FINANCE_FIELDS.map((f) => [f.name, String(values[f.name])]));
const asNumbers = (form: Record<string, string>) => Object.fromEntries(FINANCE_FIELDS.map((f) => [f.name, form[f.name].trim() === "" ? null : Number(form[f.name])]));

function Preview({ form, policy }: { form: Record<string, string>; policy: PricingPolicy }) {
  const typed = asNumbers(form);
  const [gst, stitchingMin, stitching, customColour] = FINANCE_FIELDS.map((f) => storedValue(f, typed[f.name]));
  if (gst === null || stitchingMin === null || stitching === null || customColour === null) return <p className="type-label">Correct the values to see the preview.</p>;
  const next = { ...policy, stitchingMinPaise: stitchingMin, stitchingBps: stitching, customColourBps: customColour };
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <caption className="sr-only">Charges with the values in the boxes</caption>
        <thead className="bg-sage">
          <tr>
            {["Saree price", "GST inside it", "Blouse stitching", "Custom colour"].map((h) => (
              <th key={h} scope="col" className={cn(th, "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SAMPLES.map((price) => {
            const q = quote(price, { stitching: true, customColour: true }, next);
            return (
              <tr key={price} className="border-t border-parchment">
                {[price, includedTaxPaise(price, gst), q.stitchingPaise, q.customColourPaise].map((paise, i) => (
                  <td key={i} className={cn(td, "text-right tabular-nums")}>
                    {formatInr(paise)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FinanceSettings({ values, policy }: { values: FinanceValues; policy: PricingPolicy }) {
  const router = useRouter();
  const [form, setForm] = useState<Record<string, string>>(() => asText(values));
  const [shown, setShown] = useState(values);
  const [problem, setProblem] = useState("");
  const [wrong, setWrong] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  // Fresh values from the server (after a save, or someone else's) replace what is in the boxes.
  if (FINANCE_FIELDS.some((f) => shown[f.name] !== values[f.name])) {
    setShown(values);
    setForm(asText(values));
  }

  const save = () =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      setWrong([]);
      try {
        const result = await saveFinanceSettingsAction(asNumbers(form), values);
        if (result.ok) {
          setNotice(result.changed > 0 ? "Saved. New orders use these values." : "Nothing was changed.");
          router.refresh();
        } else if (result.problem === "invalid") {
          setWrong(result.fields);
          setProblem("Check the marked values. Nothing was saved.");
        } else if (result.problem === "changed") {
          setProblem("Someone else changed these settings. The latest values are shown; make your change again.");
          router.refresh();
        } else setProblem(result.problem === "denied" ? "You no longer have permission to do this. Nothing was changed." : "Something went wrong and nothing was saved. Try again.");
      } catch {
        setProblem("Something went wrong and nothing was saved. Try again.");
      }
    });

  return (
    <>
      <PageHeading title="Financial settings" />
      <div className="flex max-w-3xl flex-col gap-4">
        <p role="status" className={notice ? "type-label rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
          {notice}
        </p>
        {problem ? <Alert>{problem}</Alert> : null}
        <Panel>
          <form
            noValidate
            className="flex flex-col gap-5 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            {FINANCE_FIELDS.map((f) => (
              <div key={f.name} className="flex flex-col gap-1">
                <label htmlFor={f.name} className="type-label font-medium">
                  {f.label}
                </label>
                <input
                  id={f.name}
                  type="number"
                  min={0}
                  max={f.max}
                  step={f.unit === "%" ? "0.01" : "1"}
                  value={form[f.name]}
                  onChange={(event) => setForm({ ...form, [f.name]: event.target.value })}
                  aria-invalid={wrong.includes(f.name)}
                  aria-describedby={`${f.name}-help`}
                  className={`${control} max-w-xs`}
                />
                <p id={`${f.name}-help`} className={wrong.includes(f.name) ? "type-label text-error" : "type-label text-muted"}>
                  {f.help} Allowed: 0 to {f.max}.
                </p>
              </div>
            ))}
            <Button type="submit" className="self-start" pending={pending}>
              Save settings
            </Button>
          </form>
        </Panel>
        <Panel>
          <div className="flex flex-col gap-3 p-5">
            <h2 className="type-section text-peacock">Preview</h2>
            <Preview form={form} policy={policy} />
          </div>
        </Panel>
        <Note>Orders already placed keep their prices, tax, invoices and refund amounts. Delivery days and timings belong to Customer Support.</Note>
      </div>
    </>
  );
}

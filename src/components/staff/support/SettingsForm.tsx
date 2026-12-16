"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { SETTING_FIELDS, type SettingValues } from "@/modules/support/settings-fields";
import { saveSettingsAction } from "@/modules/support/staff-actions";
import { Alert, control, Note, PageHeading, Panel } from "../ui";

const asText = (values: SettingValues) => Object.fromEntries(SETTING_FIELDS.map((f) => [f.name, String(values[f.name])]));

export function SettingsForm({ values }: { values: SettingValues }) {
  const router = useRouter();
  const [form, setForm] = useState<Record<string, string>>(() => asText(values));
  const [shown, setShown] = useState(values);
  const [problem, setProblem] = useState("");
  const [wrong, setWrong] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  // Fresh values from the server (after a save, or someone else's) replace what is in the boxes.
  if (SETTING_FIELDS.some((f) => shown[f.name] !== values[f.name])) {
    setShown(values);
    setForm(asText(values));
  }

  const save = () =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      setWrong([]);
      const next = Object.fromEntries(SETTING_FIELDS.map((f) => [f.name, f.type === "time" || form[f.name].trim() === "" ? form[f.name] : Number(form[f.name])]));
      try {
        const result = await saveSettingsAction(next, values);
        if (result.ok) {
          setNotice(result.changed > 0 ? "Saved. New orders use these settings." : "Nothing was changed.");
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
      <PageHeading title="Settings" />
      <div className="flex max-w-2xl flex-col gap-4">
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
            {SETTING_FIELDS.map((f) => (
              <div key={f.name} className="flex flex-col gap-1">
                <label htmlFor={f.name} className="type-label font-medium">
                  {f.label}
                </label>
                <input
                  id={f.name}
                  type={f.type}
                  {...(f.type === "number" ? { min: f.min, max: f.max } : {})}
                  value={form[f.name]}
                  onChange={(event) => setForm({ ...form, [f.name]: event.target.value })}
                  aria-invalid={wrong.includes(f.name)}
                  aria-describedby={`${f.name}-help`}
                  className={`${control} max-w-xs`}
                />
                <p id={`${f.name}-help`} className={wrong.includes(f.name) ? "type-label text-madder" : "type-label text-muted"}>
                  {f.help}
                  {f.type === "number" ? ` Allowed: ${f.min} to ${f.max}.` : ""}
                </p>
              </div>
            ))}
            <Button type="submit" className="self-start" pending={pending}>
              Save settings
            </Button>
          </form>
        </Panel>
        <Note>Orders already placed keep their estimate and timing. Tax, prices and fees belong to Finance.</Note>
      </div>
    </>
  );
}

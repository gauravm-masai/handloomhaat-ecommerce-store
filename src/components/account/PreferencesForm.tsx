"use client";

import { useActionState, useMemo } from "react";
import { FormMessage, Submit } from "@/components/auth/formParts";
import { makeTranslate } from "@/lib/translate";
import { saveConsentsAction } from "@/modules/account/actions";
import { idle } from "@/modules/auth/formState";

type Choice = { name: "marketing" | "ai" | "tryOn"; on: boolean; since: string | null };

/** Three separate choices. Each is saved on its own: switching one never changes another. */
export function PreferencesForm({ copy, choices }: { copy: Record<string, string>; choices: Choice[] }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(saveConsentsAction, idle);
  return (
    <form action={action} className="flex max-w-xl flex-col gap-5">
      <FormMessage state={state} t={t} />
      {choices.map((c) => (
        <div key={c.name}>
          <label className="type-body flex items-start gap-3">
            <input type="checkbox" name={c.name} defaultChecked={c.on} aria-describedby={`pref-${c.name}`} className="mt-1 size-5 shrink-0 accent-peacock" />
            <span>{t(`prefs.${c.name}`)}</span>
          </label>
          <p id={`pref-${c.name}`} className="type-label ml-8 mt-1 text-muted">
            {t(`prefs.${c.name}.help`)}
            {c.since ? ` ${t("prefs.since", { date: c.since })}` : ""}
          </p>
        </div>
      ))}
      <div className="max-w-xs">
        <Submit label={t("prefs.save")} pendingLabel={t("prefs.saving")} />
      </div>
    </form>
  );
}

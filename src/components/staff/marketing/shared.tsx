"use client";

import { useId, useState, useTransition, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { control } from "../ui";

export const PROBLEMS: Record<string, string> = {
  name: "Enter a campaign name.",
  duplicate: "That has already been saved, or a live campaign already uses the name.",
  choice: "One of the chosen placements or offers is no longer free. Close this window and try again.",
  state: "This campaign has already changed. Close this window and check the list.",
  content: "Fill in every field. Positions are whole numbers from 1.",
  changed: "Someone else has changed this. Close this window and open it again.",
  target: "Choose a published, public destination or product.",
  artwork: "This picture belongs to a different product. Choose that product’s picture.",
  campaign: "Choose a live campaign.",
  featured: "That collection is already featured. Edit the existing entry.",
  missing: "That item can no longer be changed this way.",
  offer: "Check the name, dates, a discount above zero, a percentage up to 100 and whole limits.",
  code: "That code is already used by another published offer in the same period.",
  coupon: "Your role cannot create or change coupon codes.",
  adjust: "Choose a member, a whole number of points above zero and give a reason.",
  stale: "The balance has changed. Check it and try again.",
  overdraft: "A debit cannot be more than the available balance.",
  rules: "Use whole numbers above zero, a valid date and a Platinum threshold above Gold.",
  summary: "Describe what you are changing.",
  access: "Those choices could not be read. Close this window and try again.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

/** Runs one save at a time and keeps the reason it was refused. */
export function useRun(onDone: (notice: string) => void) {
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const run = (work: () => Promise<{ ok: boolean; problem?: string }>, notice: string) =>
    startTransition(async () => {
      setProblem("");
      try {
        const result = await work();
        if (result.ok) onDone(notice);
        else setProblem(PROBLEMS[result.problem ?? "server"] ?? PROBLEMS.server);
      } catch {
        setProblem(PROBLEMS.server);
      }
    });
  return { problem, setProblem, pending, run };
}

export function Status({ notice }: { notice: string }) {
  return (
    <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
      {notice}
    </p>
  );
}

type Option = { value: string; label: string };

export function Select({ label, options, ...select }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: readonly Option[] }) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="type-label mb-2 font-medium">
        {label}
      </label>
      <select id={id} className={control} {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextArea({ label, ...area }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="type-label mb-2 font-medium">
        {label}
      </label>
      <textarea id={id} rows={3} className={`${control} py-2`} {...area} />
    </div>
  );
}

export function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="type-label flex min-h-11 cursor-pointer items-center gap-3 px-1">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export const toggle = (list: string[], value: string, on: boolean) => (on ? [...list, value] : list.filter((v) => v !== value));

export const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

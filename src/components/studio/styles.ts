import { cn } from "@/lib/cn";

export const chip = (on: boolean) =>
  cn(
    "type-body inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-4 font-medium transition-colors",
    on ? "border-peacock bg-peacock text-ivory" : "border-field-border bg-transparent text-ink hover:bg-sage",
  );
export const selectClass = "type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";
export const linkButton = "type-body inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4";

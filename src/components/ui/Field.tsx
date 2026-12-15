import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  help?: string;
  /** Specific, actionable message. The entered value is kept by the caller. */
  error?: string;
  id?: string;
};

/** Persistent label, optional help and inline error, wired for screen readers. */
export function Field({ label, help, error, id, className, ...input }: FieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const helpId = help ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col", className)}>
      <label htmlFor={fieldId} className="type-label mb-2 font-medium text-ink">
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "type-body min-h-11 rounded-control border bg-ivory px-3 py-2 text-ink",
          "placeholder:text-muted disabled:opacity-60",
          error ? "border-2 border-error" : "border-field-border",
        )}
        {...input}
      />
      {help ? (
        <p id={helpId} className="type-label mt-2 text-muted">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="type-label mt-2 font-medium text-error">
          <span className="font-semibold">Error: </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}

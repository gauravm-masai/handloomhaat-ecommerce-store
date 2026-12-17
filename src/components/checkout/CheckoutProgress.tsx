import { cn } from "@/lib/cn";

export type ProgressLabels = { label: string; steps: [string, string, string, string]; done: string; current: string };

/**
 * Where the shopper is in buying: Bag, Delivery, Payment, Confirmation.
 * `current` is the step being worked on (0 to 3); earlier steps show as done.
 * `complete` marks every step done, for the confirmation page.
 */
export function CheckoutProgress({ labels, current, complete = false, className }: { labels: ProgressLabels; current: 0 | 1 | 2 | 3; complete?: boolean; className?: string }) {
  return (
    <nav aria-label={labels.label} className={cn("mb-6", className)}>
      <ol className="flex items-center">
        {labels.steps.map((name, i) => {
          const done = complete || i < current;
          const here = !complete && i === current;
          return (
            <li key={name} aria-current={here ? "step" : undefined} className={cn("flex items-center", i < 3 && "flex-1")}>
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "type-label grid size-8 shrink-0 place-items-center rounded-full border-2 font-semibold",
                    done ? "border-peacock bg-peacock text-ivory" : here ? "border-peacock bg-ivory text-peacock" : "border-field-border bg-ivory text-muted",
                  )}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span className={cn("type-body", here ? "font-semibold text-peacock" : done ? "font-medium text-ink" : "text-muted")}>
                  {name}
                  <span className="sr-only"> ({done ? labels.done : here ? labels.current : ""})</span>
                </span>
              </span>
              {i < 3 ? <span aria-hidden="true" className={cn("mx-3 h-0.5 flex-1", done ? "bg-peacock" : "bg-field-border")} /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

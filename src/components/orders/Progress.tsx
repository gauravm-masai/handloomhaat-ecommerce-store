/**
 * The milestone track. Each step is a list item with its state in words, so it
 * does not depend on colour: finished steps are filled, the current one is bold
 * and marked as the current step.
 */
export function Progress({ steps, current, label }: { steps: { id: string; label: string }[]; current: string; label: string }) {
  const at = steps.findIndex((s) => s.id === current);
  return (
    <ol aria-label={label} className="mt-6 flex items-start">
      {steps.map((step, i) => {
        const done = i <= at;
        const now = i === at;
        return (
          <li key={step.id} aria-current={now ? "step" : undefined} className="relative flex-1 text-center">
            {i < steps.length - 1 ? <span aria-hidden="true" className="absolute left-1/2 top-2 h-px w-full bg-taupe" /> : null}
            <span
              aria-hidden="true"
              className={`relative z-10 mx-auto mb-2 block size-3.5 rounded-full border-2 ${done ? "border-peacock bg-peacock" : "border-taupe bg-ivory"} ${now ? "ring-2 ring-peacock ring-offset-2 ring-offset-sage" : ""}`}
            />
            <span className={`type-label block text-[0.6875rem] sm:text-sm ${now ? "font-bold text-peacock" : "text-muted"}`}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

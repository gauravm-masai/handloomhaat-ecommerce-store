import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { formatDayShort } from "@/lib/dates";
import { PRESETS, type Period, type Range } from "@/modules/analytics/period";
import { Alert, control, textButton } from "../ui";

export const dayLabel = (date: string) => formatDayShort(new Date(`${date}T12:00:00+05:30`));
const rangeLabel = ({ from, to }: Range) => (from === to ? dayLabel(from) : `${dayLabel(from)} – ${dayLabel(to)}`);

const PRESET_LABELS = { 7: "7 days", 30: "30 days", 0: "Today · live" } as const;
const PROBLEMS = {
  incomplete: "Enter both dates.",
  reversed: "The start date is after the end date.",
  future: "The end date is in the future.",
  long: "Choose a year or less.",
};

/** `keep` holds a report's own filters, which a change of dates leaves alone. Reset clears them too. */
export function PeriodBar({ path, period, today, keep = {} }: { path: string; period: Period; today: string; keep?: Record<string, string> }) {
  const quickHref = (days: number) => {
    const text = new URLSearchParams({ ...keep, ...(days === 30 ? {} : { days: String(days) }) }).toString();
    return text ? `${path}?${text}` : path;
  };
  return (
    <div className="mb-6 flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Quick periods" className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <ButtonLink
              key={p}
              href={quickHref(p)}
              variant={period.preset === p ? "accent" : "secondary"}
              aria-current={period.preset === p ? "true" : undefined}
            >
              {PRESET_LABELS[p]}
            </ButtonLink>
          ))}
        </nav>
        {/* Keyed by the dates, so the fields follow a quick period or a reset. */}
        <form key={`${period.from}:${period.to}`} method="get" action={path} className="flex flex-wrap items-end gap-3">
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <label className="type-label flex flex-col gap-1 font-medium">
            From
            <input type="date" name="from" defaultValue={period.from} max={today} className={control} />
          </label>
          <label className="type-label flex flex-col gap-1 font-medium">
            Through
            <input type="date" name="to" defaultValue={period.to} max={today} className={control} />
          </label>
          <Button type="submit" variant="secondary">
            Apply
          </Button>
          <Link href={path} className={textButton}>
            Reset
          </Link>
        </form>
      </div>
      {period.problem ? <Alert>{PROBLEMS[period.problem]} Showing the last 30 days.</Alert> : null}
      <p className="type-label text-peacock">
        {period.live ? <strong>Live · today is not complete · </strong> : null}
        {rangeLabel(period)} <span className="text-muted">compared with</span> {rangeLabel(period.previous)} <span className="text-muted">(India time)</span>
      </p>
    </div>
  );
}

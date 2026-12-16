import { type MetricKey, showValue } from "@/modules/analytics/metrics";
import type { MetricDetail } from "@/modules/analytics/service";
import { td, th } from "../ui";
import { dayLabel } from "./PeriodBar";

/** The same figures as the chart, day by day beside the matching earlier day. */
export function DailyTable({ metric, daily }: { metric: MetricKey; daily: MetricDetail["daily"] }) {
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">Daily figures for the selected and previous periods</caption>
      <thead className="bg-sage">
        <tr>
          {["Day", "Selected", "Previous day in comparison", "Previous"].map((heading) => (
            <th key={heading} scope="col" className={th}>
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {daily.map((row) => (
          <tr key={row.day} className="border-t border-parchment">
            <th scope="row" className={`${td} text-left font-medium`}>
              {dayLabel(row.day)}
            </th>
            <td className={td}>{showValue(metric, row.values[metric])}</td>
            <td className={td}>{dayLabel(row.previousDay)}</td>
            <td className={td}>{showValue(metric, row.previousValues[metric])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

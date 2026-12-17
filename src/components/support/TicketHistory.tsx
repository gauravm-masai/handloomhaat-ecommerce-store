"use client";

import { useState } from "react";
import { TicketDetail } from "./TicketDetail";
import type { TicketView } from "@/modules/support/tickets";

type Copy = Record<string, string>;
const FILTERS = ["ALL", "OPEN", "WAITING_CUSTOMER", "CLOSED"] as const;
type Filter = (typeof FILTERS)[number];

/** The statuses each filter keeps. "Open" is everything still being worked on; "Closed" is resolved or closed. */
const KEEPS: Record<Filter, TicketView["status"][]> = {
  ALL: ["QUEUED", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"],
  OPEN: ["QUEUED", "IN_PROGRESS"],
  WAITING_CUSTOMER: ["WAITING_CUSTOMER"],
  CLOSED: ["RESOLVED", "CLOSED"],
};

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (w, k: string) => String(v[k] ?? w));

/** Every ticket the shopper has raised, newest first, with the day it was raised and a status filter. */
export function TicketHistory({ tickets, copy }: { tickets: TicketView[]; copy: Copy }) {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [viewing, setViewing] = useState<string | null>(null);
  const shown = tickets.filter((t) => KEEPS[filter].includes(t.status));
  const count = (f: Filter) => tickets.filter((t) => KEEPS[f].includes(t.status)).length;
  const viewed = tickets.find((t) => t.id === viewing);

  return (
    <div>
      <div role="group" aria-label={copy["history.filter"]} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`type-label min-h-11 rounded-full border border-peacock px-4 ${filter === f ? "bg-peacock text-ivory" : "text-peacock hover:bg-sage"}`}
          >
            {copy[`history.filter.${f}`]} ({count(f)})
          </button>
        ))}
      </div>
      <p role="status" className="type-label mt-3 text-muted">
        {fill(copy["history.count"], { shown: shown.length, total: tickets.length })}
      </p>
      {shown.length === 0 ? (
        <p className="type-body mt-4 rounded-panel bg-sage p-6">{tickets.length === 0 ? copy["tickets.empty"] : copy["history.none"]}</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-sage border-y border-sage">
          {shown.map((t) => (
            <li key={t.id} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr_auto] sm:items-center">
              <p className="type-label text-muted">
                <span className="sr-only">{copy["history.created"]}: </span>
                {t.createdDate}
              </p>
              <div className="min-w-0">
                <p className="type-label font-semibold uppercase tracking-wider text-madder">
                  {copy[`status.${t.status}`]} · {t.code}
                </p>
                <p className="type-body break-words font-semibold text-peacock">{t.subject}</p>
                <p className="type-label text-muted">{[t.context, fill(copy["tickets.priority"], { priority: copy[`priority.${t.priority}`] })].filter(Boolean).join(" · ")}</p>
              </div>
              <button type="button" onClick={() => setViewing(t.id)} className="type-body inline-flex min-h-11 items-center justify-self-start text-peacock underline underline-offset-4 sm:justify-self-end">
                {copy["tickets.view"]}
              </button>
            </li>
          ))}
        </ul>
      )}
      {viewed ? <TicketDetail key={viewed.id} ticket={viewed} copy={copy} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

// How funnel events become visits. Pure, so it is tested without a database.

export const IDLE_MS = 30 * 60_000;
export const FUNNEL = ["PRODUCT_VIEW", "CART", "CHECKOUT", "CONFIRMATION"] as const;

export type Step = (typeof FUNNEL)[number] | "STYLIST" | "TRY_ON";
export type Visit = { visitorId: string; step: Step; at: Date };

/** A visitor's events in time order, split wherever more than 30 minutes pass without one. */
export function sessions(events: Visit[]): Visit[][] {
  const order = (e: Visit) => (FUNNEL as readonly Step[]).indexOf(e.step);
  const sorted = [...events].sort((a, b) => a.visitorId.localeCompare(b.visitorId) || a.at.getTime() - b.at.getTime() || order(a) - order(b));
  const found: Visit[][] = [];
  let last: Visit | undefined;
  for (const event of sorted) {
    if (!last || last.visitorId !== event.visitorId || event.at.getTime() - last.at.getTime() > IDLE_MS) found.push([]);
    found[found.length - 1].push(event);
    last = event;
  }
  return found;
}

/** How far a visit got, taking the steps strictly in order. Repeats add nothing. */
function reached(session: Visit[]) {
  let next = 0;
  for (const { step } of session) if (step === FUNNEL[next]) next += 1;
  return next;
}

/** Visits that used a feature, and those that then placed an order in the same visit. */
function usage(visits: Visit[][], feature: Step) {
  let used = 0;
  let ordered = 0;
  for (const session of visits) {
    const first = session.findIndex((e) => e.step === feature);
    if (first < 0) continue;
    used += 1;
    if (session.slice(first + 1).some((e) => e.step === "CONFIRMATION")) ordered += 1;
  }
  return { sessions: used, ordered };
}

/** Totals for the visits that began from `from` up to, not including, `to`. */
export function summariseFunnel(events: Visit[], from: Date, to: Date) {
  const visits = sessions(events).filter((s) => s[0].at >= from && s[0].at < to);
  const depth = visits.map(reached);
  const counts = FUNNEL.map((_, i) => depth.filter((d) => d > i).length);
  const steps = FUNNEL.map((step, i) => ({ step, sessions: counts[i], percent: counts[0] ? (counts[i] / counts[0]) * 100 : null }));
  return { visits: visits.length, steps, stylist: usage(visits, "STYLIST"), tryOn: usage(visits, "TRY_ON") };
}

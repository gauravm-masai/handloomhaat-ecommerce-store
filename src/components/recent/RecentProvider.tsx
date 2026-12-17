"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { putBack, readVisit, viewed, without, type Visit } from "@/modules/recent/history";

// The one source for the page, the strip and every place that records a view. It
// holds product IDs only, in this tab's session storage (gone when the tab closes),
// or in memory when storage is blocked.
const KEY = "hh.recent";
let held: Visit | null = null;
const listeners = new Set<() => void>();

function snapshot(): Visit {
  if (!held) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    } catch {
      // Blocked or unreadable: start empty.
    }
    const owner = raw && typeof raw === "object" && "owner" in raw ? String(raw.owner) : "guest";
    held = readVisit(raw, owner);
  }
  return held;
}

/** Change this visit's list. A list left by another visit is discarded first. */
function write(owner: string, edit: (ids: string[]) => string[]) {
  const current = readVisit(snapshot(), owner);
  const next = { owner, ids: edit(current.ids) };
  if (held?.owner === owner && held.ids.join() === next.ids.join()) return;
  held = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Blocked or full: the list lives in memory until the tab is reloaded.
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

type Recent = {
  owner: string;
  /** Null until the tab's list has been read, which the server cannot do. */
  ids: string[] | null;
  record: (id: string) => void;
  remove: (id: string) => void;
  restore: (id: string, at: number) => void;
  clear: () => void;
};

const Context = createContext<Recent | null>(null);

export function useRecent(): Recent {
  const value = useContext(Context);
  if (!value) throw new Error("useRecent must be used inside RecentProvider");
  return value;
}

/** `owner` comes from the session on the server; when it changes, the old visit's list is wiped. */
export function RecentProvider({ owner, children }: { owner: string; children: ReactNode }) {
  const visit = useSyncExternalStore(subscribe, snapshot, () => null);
  const ids = useMemo(() => (visit === null ? null : readVisit(visit, owner).ids), [visit, owner]);

  useEffect(() => write(owner, (list) => list), [owner]);

  const record = useCallback((id: string) => write(owner, (list) => viewed(list, id)), [owner]);
  const remove = useCallback((id: string) => write(owner, (list) => without(list, id)), [owner]);
  const restore = useCallback((id: string, at: number) => write(owner, (list) => putBack(list, id, at)), [owner]);
  const clear = useCallback(() => write(owner, () => []), [owner]);

  const value = useMemo(() => ({ owner, ids, record, remove, restore, clear }), [owner, ids, record, remove, restore, clear]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

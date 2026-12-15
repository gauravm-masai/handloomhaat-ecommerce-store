"use client";

import { createContext, useContext, type ReactNode } from "react";

const Context = createContext<Record<string, string>>({});

/**
 * Hands a few already-read strings to client components that cannot read the
 * database themselves, such as an error screen. The server picks the keys.
 */
export function StringsProvider({ strings, children }: { strings: Record<string, string>; children: ReactNode }) {
  return <Context.Provider value={strings}>{children}</Context.Provider>;
}

export function useStrings(): (key: string) => string {
  const strings = useContext(Context);
  return (key) => strings[key] ?? "";
}

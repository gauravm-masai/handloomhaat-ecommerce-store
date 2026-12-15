// Remembers the listing a shopper came from, in the tab's session storage only,
// so "Back to shop" returns to the same filters, loaded pages and scroll place.
// Nothing about the shopper is stored: just an address and a number.

const KEY = "hh.listing";
const RESTORE = "hh.listing.restore";

type Memory = { href: string; y: number };

export function rememberListing(memory: Memory) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Storage can be blocked; the listing then simply opens at the top.
  }
}

export function recallListing(): Memory | null {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (parsed && typeof parsed === "object" && "href" in parsed && "y" in parsed) {
      const { href, y } = parsed as Memory;
      if (typeof href === "string" && href.startsWith("/products") && typeof y === "number") return { href, y };
    }
  } catch {
    // Fall through to "nothing remembered".
  }
  return null;
}

export function markRestore() {
  try {
    sessionStorage.setItem(RESTORE, "1");
  } catch {
    // Not available: the listing opens at the top.
  }
}

/** True once, right after the shopper chose "Back to shop". */
export function takeRestore(): boolean {
  try {
    const on = sessionStorage.getItem(RESTORE) === "1";
    sessionStorage.removeItem(RESTORE);
    return on;
  } catch {
    return false;
  }
}

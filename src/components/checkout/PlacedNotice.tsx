"use client";

import { useEffect, useState } from "react";

/**
 * The one-time "your order is placed" message. The checkout sends the shopper
 * here with ?placed=1; this shows the message and at once takes that mark off
 * the address, so a refresh, or coming back later, shows the order without it.
 */
export function PlacedNotice({ show, message }: { show: boolean; message: string }) {
  // Decided once, from the address the page was opened with; removing the mark later does not hide it.
  const [visible] = useState(show);
  useEffect(() => {
    if (!show) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("placed")) return;
    url.searchParams.delete("placed");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [show]);
  if (!visible) return null;
  return (
    <p role="status" className="type-body mb-4 rounded-control border border-peacock bg-sage p-3 font-medium text-peacock">
      {message}
    </p>
  );
}

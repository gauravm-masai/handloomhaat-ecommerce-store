"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Counts a view or a click for a campaign. It shows nothing, and a failure is ignored. */
export function sendCampaignEvent(campaignId: string, kind: "VIEW" | "CLICK") {
  fetch("/api/campaign-event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, kind }), keepalive: true }).catch(() => {});
}

/**
 * Wraps one campaign's content. A view is counted once the content is at least half on screen,
 * and a click when a link inside it is followed.
 */
export function CampaignTrack({ campaignId, children, className }: { campaignId: string; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    const node = box.current;
    if (!node || seen.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (seen.current || !entries.some((e) => e.isIntersecting)) return;
        seen.current = true;
        sendCampaignEvent(campaignId, "VIEW");
        watch.disconnect();
      },
      { threshold: 0.5 },
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, [campaignId]);
  return (
    <div ref={box} className={className} onClickCapture={(e) => (e.target as Element).closest("a[href]") && sendCampaignEvent(campaignId, "CLICK")}>
      {children}
    </div>
  );
}

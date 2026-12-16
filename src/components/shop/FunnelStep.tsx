"use client";

import { useEffect, useRef } from "react";

/** Counts this page as a step of the visit. It shows nothing, and a failure is ignored. */
export function FunnelStep({ step, page = "" }: { step: "PRODUCT_VIEW" | "CART" | "CHECKOUT"; page?: string }) {
  const sent = useRef("");
  useEffect(() => {
    const body = JSON.stringify({ step, page });
    if (sent.current === body) return;
    sent.current = body;
    fetch("/api/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [step, page]);
  return null;
}

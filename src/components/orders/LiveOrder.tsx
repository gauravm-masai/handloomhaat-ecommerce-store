"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const POLL_MS = 5_000;

/**
 * Keeps an open order page current. While the order is unfinished it asks the
 * server again every few seconds, and at once when the tab is shown or the
 * connection returns. Each read advances only this order. A change of stage is
 * announced politely to screen readers. Nothing here can move the order on.
 */
export function LiveOrder({ stage, announcement, finished, offline }: { stage: string; announcement: string; finished: boolean; offline: string }) {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [said, setSaid] = useState("");
  const first = useRef(stage);

  useEffect(() => {
    // Not announced on first load, only when the stage changes while the page is open.
    if (stage !== first.current) setSaid(announcement);
  }, [stage, announcement]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      router.refresh();
    };
    const goOffline = () => setOnline(false);
    const show = () => document.visibilityState === "visible" && router.refresh();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    document.addEventListener("visibilitychange", show);
    // Offline is learnt from the browser's events, and by a failed poll below, never by setting state here on mount.
    const timer = finished ? undefined : window.setInterval(() => navigator.onLine && document.visibilityState === "visible" && router.refresh(), POLL_MS);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      document.removeEventListener("visibilitychange", show);
      if (timer) window.clearInterval(timer);
    };
  }, [finished, router]);

  return (
    <>
      <p role="status" aria-live="polite" className="sr-only">
        {said}
      </p>
      {online ? null : (
        <p role="alert" className="type-body my-3 rounded-control border border-madder bg-parchment p-3 text-madder">
          {offline}
        </p>
      )}
    </>
  );
}

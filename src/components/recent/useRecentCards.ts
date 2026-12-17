"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { hydrateRecent } from "@/modules/recent/actions";
import type { RecentCard } from "@/modules/storefront/listing";
import { useRecent } from "./RecentProvider";

type Answer = { owner: string; asked: string[]; byId: Map<string, RecentCard> };

/**
 * The tab's IDs turned into today's cards, in visit order. The server is asked on
 * each mount, when an unknown ID appears and when the browser restores the page.
 */
export function useRecentCards() {
  const { owner, ids, clear } = useRecent();
  const router = useRouter();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  const current = answer?.owner === owner ? answer : null;
  const wanted = ids !== null && ids.length > 0 && (!current || ids.some((id) => !current.asked.includes(id)));
  const key = ids?.join() ?? "";

  useEffect(() => {
    if (!wanted || failed) return;
    let live = true;
    const asked = key.split(",");
    hydrateRecent(asked).then(
      (result) => {
        if (!live) return; // the list was cleared or changed while this was on its way
        if (result.owner !== owner) {
          // The session ended since this page was drawn: forget the list and redraw.
          clear();
          router.refresh();
        } else setAnswer({ owner, asked, byId: new Map(result.cards.map((c) => [c.id, c])) });
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [wanted, failed, key, owner, clear, router]);

  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setAnswer(null);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const cards = (ids ?? []).flatMap((id) => current?.byId.get(id) ?? []);
  return {
    cards,
    loading: ids === null || (wanted && !failed && cards.length === 0),
    failed: wanted && failed,
    retry: () => setFailed(false),
  };
}

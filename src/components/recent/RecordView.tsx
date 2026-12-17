"use client";

import { useEffect } from "react";
import { useRecent } from "./RecentProvider";

/** Sits on a product page. Effects run only on a page actually shown, never on a prefetch. */
export function RecordView({ productId }: { productId: string }) {
  const { record } = useRecent();
  useEffect(() => record(productId), [record, productId]);
  return null;
}

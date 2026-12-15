"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { markRestore, recallListing } from "@/components/shop/listingMemory";

/**
 * "Back to shop". With a remembered listing it returns to those filters and
 * that scroll place; with none (a direct visit) it opens the whole shop.
 */
export function BackToShop({ label, fallback }: { label: string; fallback: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      onClick={(event) => {
        const memory = recallListing();
        if (!memory) return;
        event.preventDefault();
        markRestore();
        router.push(memory.href, { scroll: false });
      }}
      className="type-body font-medium text-peacock underline underline-offset-4"
    >
      <span aria-hidden="true">← </span>
      {label}
    </Link>
  );
}

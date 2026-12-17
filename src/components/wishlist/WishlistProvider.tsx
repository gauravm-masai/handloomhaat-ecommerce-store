"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { makeTranslate, type Translate } from "@/lib/translate";
import { restoreToWishlist, saveToWishlist, unsaveProduct } from "@/modules/wishlist/actions";
import type { RemovedEntry } from "@/modules/wishlist/service";

type Message = { text: string; error?: boolean; undo?: RemovedEntry[]; view?: boolean };

type Wishlist = {
  t: Translate;
  has: (productId: string) => boolean;
  pending: boolean;
  /** Save or remove a product. A guest is sent to sign in and back to `returnTo`; nothing is saved for them. */
  toggle: (product: { id: string; name: string }, returnTo: string) => void;
  /** Say what happened, with Undo for removed entries. */
  announce: (message: Message) => void;
};

const Context = createContext<Wishlist | null>(null);

export function useWishlist(): Wishlist {
  const value = useContext(Context);
  if (!value) throw new Error("useWishlist must be used inside WishlistProvider");
  return value;
}

/**
 * One source of truth for every heart on the page. `saved` comes from the server
 * on each request (null for a guest), so signing out leaves nothing behind.
 */
export function WishlistProvider({ saved, copy, children }: { saved: string[] | null; copy: Record<string, string>; children: ReactNode }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [ids, flip] = useOptimistic(saved ?? [], (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const [notice, setNotice] = useState<(Message & { path: string }) | null>(null);
  const signedIn = saved !== null;

  const announce = useCallback((message: Message) => setNotice({ ...message, path }), [path]);

  const toggle = useCallback<Wishlist["toggle"]>(
    (product, returnTo) => {
      const signIn = () => router.push(`/login?next=${encodeURIComponent(returnTo)}`);
      if (!signedIn) return signIn();
      const wasSaved = ids.includes(product.id);
      setNotice(null);
      start(async () => {
        flip(product.id);
        try {
          const input = { productId: product.id };
          const result = wasSaved ? await unsaveProduct(input) : await saveToWishlist(input);
          if (!result.ok) {
            if (result.reason === "signin") signIn();
            else announce({ text: t("error.update"), error: true });
          } else if (wasSaved) announce({ text: t("removed", { name: product.name }), undo: "removed" in result ? (result.removed as RemovedEntry[]) : [] });
          else announce({ text: t("saved", { name: product.name }), view: true });
        } catch {
          announce({ text: t("error.update"), error: true });
        }
      });
    },
    [signedIn, ids, flip, router, announce, t],
  );

  const undo = (entries: RemovedEntry[]) => {
    setNotice(null);
    start(async () => {
      try {
        const result = await restoreToWishlist(entries);
        announce(result.ok ? { text: t("restored") } : { text: t("error.update"), error: true });
      } catch {
        announce({ text: t("error.update"), error: true });
      }
    });
  };

  const value = useMemo(() => ({ t, has: (id: string) => ids.includes(id), pending, toggle, announce }), [t, ids, pending, toggle, announce]);
  // A message belongs to the page it was said on, and to a signed-in shopper.
  const shown = signedIn && notice?.path === path ? notice : null;

  return (
    <Context.Provider value={value}>
      {children}
      <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 empty:hidden">
        {shown ? (
          <div className="type-body flex max-w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-panel border border-peacock bg-ivory px-4 py-2 shadow-lg">
            <span className={shown.error ? "font-medium text-error" : "text-ink"}>{shown.text}</span>
            {shown.undo?.length ? (
              <button type="button" onClick={() => undo(shown.undo ?? [])} className="min-h-11 font-semibold text-peacock underline underline-offset-4">
                {t("undo")}
              </button>
            ) : null}
            {shown.view && path !== "/account/wishlist" ? (
              <Link href="/account/wishlist" className="min-h-11 content-center font-semibold text-peacock underline underline-offset-4">
                {t("view")}
              </Link>
            ) : null}
            <button type="button" onClick={() => setNotice(null)} aria-label={t("dismiss")} className="grid size-11 place-items-center text-2xl text-peacock">
              <span aria-hidden="true">×</span>
            </button>
          </div>
        ) : null}
      </div>
    </Context.Provider>
  );
}

"use client";

import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useWishlist } from "./WishlistProvider";

/**
 * The wishlist heart. Round over a picture, or a full-width button on the product page.
 * The filled heart and the pressed state both say the piece is saved.
 */
export function HeartButton({
  product,
  returnTo,
  variant = "icon",
  className,
}: {
  product: { id: string; name: string };
  /** Where a guest comes back to after signing in. */
  returnTo: string;
  variant?: "icon" | "button";
  className?: string;
}) {
  const { t, has, toggle, pending } = useWishlist();
  const saved = has(product.id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={t(saved ? "remove.aria" : "save.aria", { name: product.name })}
      disabled={pending}
      onClick={() => toggle(product, returnTo)}
      className={cn(
        variant === "icon" ? "grid size-11 place-items-center rounded-full bg-ivory text-peacock hover:bg-sage" : buttonClasses("secondary", "w-full gap-2"),
        className,
      )}
    >
      <Icon name="wishlist" width={22} height={22} fill={saved ? "currentColor" : "none"} />
      {variant === "button" ? <span>{t(saved ? "button.saved" : "button.save")}</span> : null}
    </button>
  );
}

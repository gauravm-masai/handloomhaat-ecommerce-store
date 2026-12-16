import type { ReactNode } from "react";
import { ErrorStrings } from "@/components/editorial/States";

export default function WishlistLayout({ children }: { children: ReactNode }) {
  return <ErrorStrings keys={["wishlist.error.heading", "wishlist.error.body", "wishlist.error.retry"]}>{children}</ErrorStrings>;
}

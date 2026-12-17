import type { Strings } from "@/modules/content/strings";
import type { ProgressLabels } from "./CheckoutProgress";

/** The words for the Bag, Delivery, Payment, Confirmation indicator, read from the database on the server. */
export function progressLabels(s: Strings): ProgressLabels {
  return {
    label: s.text("checkout.progress.label"),
    steps: [s.text("checkout.progress.bag"), s.text("checkout.progress.delivery"), s.text("checkout.progress.payment"), s.text("checkout.progress.confirmation")],
    done: s.text("checkout.progress.done"),
    current: s.text("checkout.progress.current"),
  };
}

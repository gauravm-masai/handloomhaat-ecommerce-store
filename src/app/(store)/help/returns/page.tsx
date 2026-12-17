import { redirect } from "next/navigation";

// The help menu's "Returns and exchanges" link lands on the returns page.
export default function HelpReturns() {
  redirect("/account/returns");
}

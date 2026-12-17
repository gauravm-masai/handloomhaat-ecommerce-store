import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/account/AccountShell";
import { TicketHistory } from "@/components/support/TicketHistory";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { listTickets } from "@/modules/support/tickets";

// Private: only the signed-in shopper's own tickets, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ticket history" };

export default async function TicketHistoryPage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/help/tickets");
  const [s, tickets] = await Promise.all([getStrings(), listTickets(customerId, 200)]);
  return (
    <AccountShell current={s.text("support.history.crumb")}>
      <h1 className="type-page-title text-peacock">{s.text("support.history.title")}</h1>
      <p className="type-body measure mt-2">{s.text("support.history.intro")}</p>
      <div className="mt-6">
        <TicketHistory tickets={tickets} copy={s.group("support")} />
      </div>
      <Link href="/help" className="type-body mt-6 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
        {s.text("support.history.back")}
      </Link>
    </AccountShell>
  );
}

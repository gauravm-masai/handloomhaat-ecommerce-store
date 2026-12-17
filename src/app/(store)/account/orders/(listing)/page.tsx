import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/Button";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { listOrders } from "@/modules/orders/service";

// Private: each shopper sees only their own orders, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My orders" };

export default async function OrdersPage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/orders");
  const [s, orders] = await Promise.all([getStrings(), listOrders(customerId)]);

  return (
    <div>
      <h2 className="type-section text-peacock">{s.text("after.orders.title")}</h2>
      <p className="type-body measure mt-2">{s.text("after.orders.intro")}</p>
      {orders.length === 0 ? (
        <div className="mt-8 rounded-panel bg-sage p-8">
          <h2 className="type-section text-peacock">{s.text("after.orders.empty.heading")}</h2>
          <p className="type-body measure mt-2">{s.text("after.orders.empty.body")}</p>
          <ButtonLink href={s.link("after.orders.empty.cta").href} className="mt-5">
            {s.text("after.orders.empty.cta")}
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-8 flex flex-col divide-y divide-sage border-y border-sage">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <p className="type-body font-semibold">
                {s.text("after.stage.option", { number: o.number, stage: s.text(`after.stage.${o.stage}`) })}
              </p>
              <Link href={`/account/orders/${o.id}`} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                {s.text("after.orders.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

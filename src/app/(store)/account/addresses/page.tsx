import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AddressForm } from "@/components/account/AddressForm";
import { ConfirmSubmit } from "@/components/account/ConfirmSubmit";
import { Notice } from "@/components/account/Notice";
import { ButtonLink } from "@/components/ui/Button";
import { getShopperId } from "@/lib/session";
import { makeDefaultAddressAction, removeAddressAction } from "@/modules/account/actions";
import { listAddresses } from "@/modules/account/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delivery addresses" };

const NOTICES = ["address-saved", "address-default", "address-removed", "address-missing"] as const;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const action = "type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4";

export default async function AddressesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/addresses");
  const [s, addresses] = await Promise.all([getStrings(), listAddresses(customerId)]);
  const edit = one(q.edit);
  // The form's words: the checkout field labels and errors, plus this page's own.
  const copy = { ...s.group("checkout"), ...s.group("acct") };

  if (edit) {
    const current = edit === "new" ? null : addresses.find((a) => a.id === edit);
    // An ID that is not one of this shopper's addresses just shows the list.
    if (edit === "new" || current) {
      return (
        <section aria-labelledby="address-form">
          <h2 id="address-form" className="type-section mb-5 text-peacock">
            {s.text(current ? "acct.addresses.form.edit" : "acct.addresses.form.add")}
          </h2>
          <AddressForm copy={copy} initial={current ? { ...current } : null} />
        </section>
      );
    }
  }

  return (
    <section aria-labelledby="addresses">
      <Notice s={s} code={one(q.notice)} allowed={NOTICES} />
      <h2 id="addresses" className="type-section mb-2 text-peacock">
        {s.text("acct.addresses.title")}
      </h2>
      <p className="type-body measure mb-5">{s.text("acct.addresses.intro")}</p>
      {addresses.length === 0 ? <p className="type-body mb-5 rounded-panel bg-sage p-6">{s.text("acct.addresses.empty")}</p> : null}
      <ul>
        {addresses.map((a) => (
          <li key={a.id} className="border-b border-field-border py-5">
            <p className="type-label text-tobacco">
              {s.text(`acct.addresses.label.${a.label}`)}
              {a.isDefault ? ` · ${s.text("acct.addresses.default")}` : ""}
            </p>
            <h3 className="type-body font-semibold text-peacock">{a.recipientName}</h3>
            <p className="type-body">{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</p>
            <p className="type-body">{a.phone}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <Link href={`/account/addresses?edit=${a.id}`} className={action}>
                {s.text("acct.addresses.edit")}
              </Link>
              {a.isDefault ? null : (
                <form action={makeDefaultAddressAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className={action}>
                    {s.text("acct.addresses.makeDefault")}
                  </button>
                </form>
              )}
              <form action={removeAddressAction}>
                <input type="hidden" name="id" value={a.id} />
                <ConfirmSubmit label={s.text("acct.addresses.remove")} question={s.text("acct.addresses.remove.confirm")} className={action} />
              </form>
            </div>
          </li>
        ))}
      </ul>
      <ButtonLink href="/account/addresses?edit=new" variant="secondary" className="mt-6">
        {s.text("acct.addresses.add")}
      </ButtonLink>
    </section>
  );
}

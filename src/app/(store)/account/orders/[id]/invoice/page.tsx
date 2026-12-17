import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InvoiceDocument } from "@/components/checkout/InvoiceDocument";
import { PrintButton } from "@/components/checkout/PrintButton";
import { ButtonLink } from "@/components/ui/Button";
import { getShopperId } from "@/lib/session";
import { getInvoice } from "@/modules/checkout/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice" };

/** The invoice as issued: it reads only its own snapshot, so later product edits never change it. Priced even when the parcel hides prices. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customerId = await getShopperId();
  if (!customerId) redirect(`/login?next=/account/orders/${id}/invoice`);
  const [s, invoice] = await Promise.all([getStrings(), getInvoice(customerId, id)]);
  if (!invoice) notFound();

  return (
    <div className="max-w-4xl  pt-8">
      <InvoiceDocument
        invoice={invoice}
        strings={s}
        actions={
          <div className="flex gap-3 print:hidden">
            <PrintButton label={s.text("invoice.print")} />
            <ButtonLink href={`/account/orders/${id}`} variant="secondary">
              {s.text("invoice.back")}
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}

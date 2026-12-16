import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/checkout/InvoiceDocument";
import { PrintButton } from "@/components/checkout/PrintButton";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { textButton } from "@/components/staff/ui";
import { getStrings } from "@/modules/content/strings";
import { getFinanceInvoice } from "@/modules/finance/records";
import { requireStaff } from "@/modules/staff-auth/session";

/** The address is the order's ID: an order has exactly one invoice. */
export default async function FinanceInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("invoice.view")) return <NotAllowed />;
  const [strings, invoice] = await Promise.all([getStrings(), getFinanceInvoice(actor.id, (await params).id)]);
  if (!invoice) notFound();
  return (
    <div className="max-w-4xl">
      <InvoiceDocument
        invoice={invoice}
        strings={strings}
        actions={
          <div className="flex items-center gap-4 print:hidden">
            <PrintButton label={strings.text("invoice.print")} />
            <Link href="/internal/finance/invoices" className={textButton}>
              All invoices
            </Link>
          </div>
        }
      />
    </div>
  );
}

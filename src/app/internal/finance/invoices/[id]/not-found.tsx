import Link from "next/link";
import { textButton } from "@/components/staff/ui";

export default function InvoiceNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="type-section text-peacock">No invoice for this order</h1>
      <Link href="/internal/finance/invoices" className={textButton}>
        All invoices
      </Link>
    </div>
  );
}

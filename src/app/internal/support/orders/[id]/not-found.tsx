import Link from "next/link";
import { textButton } from "@/components/staff/ui";

export default function OrderNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="type-section text-peacock">No such order</h1>
      <Link href="/internal/support/orders" className={textButton}>
        Back to all orders
      </Link>
    </div>
  );
}

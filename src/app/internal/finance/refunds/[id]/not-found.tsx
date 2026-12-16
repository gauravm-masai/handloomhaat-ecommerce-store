import Link from "next/link";
import { textButton } from "@/components/staff/ui";

export default function RefundNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="type-section text-peacock">No such refund request</h1>
      <Link href="/internal/finance/refunds" className={textButton}>
        Back to the queue
      </Link>
    </div>
  );
}

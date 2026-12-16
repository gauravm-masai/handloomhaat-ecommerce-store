import Link from "next/link";
import { textButton } from "@/components/staff/ui";

export default function TicketNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="type-section text-peacock">No such ticket</h1>
      <Link href="/internal/support/tickets" className={textButton}>
        Back to the queue
      </Link>
    </div>
  );
}

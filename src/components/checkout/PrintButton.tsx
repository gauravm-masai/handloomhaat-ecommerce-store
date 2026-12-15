"use client";

import { Button } from "@/components/ui/Button";

/** Opens the browser's print dialog, which also saves a PDF. A real PDF file is a later build. */
export function PrintButton({ label }: { label: string }) {
  return <Button onClick={() => window.print()}>{label}</Button>;
}

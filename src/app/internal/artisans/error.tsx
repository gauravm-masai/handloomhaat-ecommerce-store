"use client";

import { Button } from "@/components/ui/Button";

export default function ArtisansError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <h1 className="type-section text-peacock">The maker records could not be loaded</h1>
      <p className="type-body">Nothing was changed. Try again.</p>
      <Button variant="accent" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}

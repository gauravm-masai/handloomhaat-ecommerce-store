import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { StringsProvider } from "@/components/ui/StringsContext";
import { getStrings } from "@/modules/content/strings";

/** A loading placeholder shaped like a page of cards. The label is read aloud once. */
export function CardsSkeleton({ label }: { label: string }) {
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="mb-6 h-56 animate-pulse rounded-panel bg-parchment" />
      <ul className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} aria-hidden="true">
            <div className="aspect-[3/2] animate-pulse rounded-panel bg-sage" />
            <div className="mt-3 h-4 w-1/2 animate-pulse rounded-control bg-sage" />
            <div className="mt-2 h-6 w-3/4 animate-pulse rounded-control bg-sage" />
          </li>
        ))}
      </ul>
    </Container>
  );
}

/** The words an error screen needs. It runs in the browser and cannot read the database, so the server passes them down. */
export async function ErrorStrings({ keys, children }: { keys: string[]; children: ReactNode }) {
  const s = await getStrings();
  return <StringsProvider strings={Object.fromEntries(keys.map((k) => [k, s.text(k)]))}>{children}</StringsProvider>;
}

/** A missing or withdrawn page: a calm message and the way back. */
export async function Unavailable({ prefix }: { prefix: "stories" | "heritage" | "lookbook" }) {
  const s = await getStrings();
  const back = s.link(`${prefix}.unavailable.link`);
  return (
    <Container className="py-16">
      <h1 className="type-page-title text-peacock">{s.text(`${prefix}.unavailable.heading`)}</h1>
      <p className="type-body measure mt-3">{s.text(`${prefix}.unavailable.body`)}</p>
      <ButtonLink href={back.href} className="mt-6">
        {back.label}
      </ButtonLink>
    </Container>
  );
}

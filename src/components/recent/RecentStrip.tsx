"use client";

import Link from "next/link";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import { makeTranslate } from "@/lib/translate";
import { useRecentCards } from "./useRecentCards";

const SHOWN = 4;

/** The latest few, under a listing. It takes no space until something has been viewed. */
export function RecentStrip({ copy }: { copy: Record<string, string> }) {
  const t = makeTranslate(copy);
  const { cards } = useRecentCards();
  if (cards.length === 0) return null;
  return (
    <Container className="pb-16">
      <section aria-labelledby="recent-strip" className="border-t border-gold pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-strip" className="type-section text-peacock">
            {t("title")}
          </h2>
          <Link href="/recently-viewed" className="type-body min-h-11 content-center font-semibold text-peacock underline underline-offset-4">
            {t("strip.all")}
          </Link>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-6">
          {cards.slice(0, SHOWN).map((card) => (
            <li key={card.id}>
              <Link href={card.href} className="flex flex-col gap-1 text-ink no-underline hover:underline">
                <span className="relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                  {card.image ? <Image src={card.image.url} srcSet={card.image.srcSet} alt="" fill sizes="(min-width: 640px) 22vw, 46vw" className="object-cover" /> : null}
                </span>
                <span className="type-body font-semibold">{card.name}</span>
                <span className="type-label text-muted">
                  {card.priceFrom ? `${t("from")} ` : ""}
                  {card.price}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Container>
  );
}

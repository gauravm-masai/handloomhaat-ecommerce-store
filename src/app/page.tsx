import { Container } from "@/components/ui/Container";

/*
 * Hero copy panel from the approved homepage. The photograph, weave tiles, new
 * arrivals and maker story follow once their artwork and catalogue data exist.
 */
export default function Home() {
  return (
    <section className="bg-parchment">
      <Container className="py-12 lg:py-24">
        <p className="type-label font-semibold uppercase tracking-widest text-madder">
          The handloom edit
        </p>
        <h1 className="type-campaign mt-4 max-w-[20ch] text-peacock">
          Woven by hand, rooted in place.
        </h1>
        <p className="type-body measure mt-4 text-ink">
          Discover Indian textiles by weave, region and maker.
        </p>
      </Container>
    </section>
  );
}

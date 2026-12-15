import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

/** A product that does not exist, was withdrawn or may not be shown: a calm page with the way back. */
export default async function ProductNotFound() {
  const s = await getStrings();
  const back = s.link("pdp.unavailable.link");
  return (
    <Container className="py-16">
      <h1 className="type-page-title text-peacock">{s.text("pdp.unavailable.heading")}</h1>
      <p className="type-body measure mt-3">{s.text("pdp.unavailable.body")}</p>
      <ButtonLink href={back.href} className="mt-6">
        {back.label}
      </ButtonLink>
    </Container>
  );
}

import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

/** A weaver that does not exist: a calm page with the way back. */
export default async function WeaverNotFound() {
  const s = await getStrings();
  const back = s.link("weaver.unavailable.link");
  return (
    <Container className="py-16">
      <h1 className="type-page-title text-peacock">{s.text("weaver.unavailable.heading")}</h1>
      <p className="type-body measure mt-3">{s.text("weaver.unavailable.body")}</p>
      <ButtonLink href={back.href} className="mt-6">
        {back.label}
      </ButtonLink>
    </Container>
  );
}

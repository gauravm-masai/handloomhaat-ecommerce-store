import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export default async function OrderNotFound() {
  const s = await getStrings();
  return (
    <Container className="py-16">
      <h1 className="type-page-title text-peacock">{s.text("order.notfound.heading")}</h1>
      <p className="type-body measure mt-3">{s.text("order.notfound.body")}</p>
      <ButtonLink href={s.link("pdp.back.fallback").href} className="mt-6">
        {s.text("order.continue")}
      </ButtonLink>
    </Container>
  );
}

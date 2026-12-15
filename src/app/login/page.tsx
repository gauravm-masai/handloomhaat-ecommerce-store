import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

// A stand-in until sign-in is built. It keeps the guest's way back so the real page can honour it.
export default async function LoginPage() {
  const s = await getStrings();
  return (
    <Container className="py-16">
      <h1 className="type-page-title text-peacock">{s.text("login.title")}</h1>
      <p className="type-body measure mt-3">{s.text("login.body")}</p>
      <ButtonLink href={s.link("pdp.back.fallback").href} className="mt-6">
        {s.text("login.back")}
      </ButtonLink>
    </Container>
  );
}

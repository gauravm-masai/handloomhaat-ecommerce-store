import Link from "next/link";
import { footerGroups } from "@/config/navigation";
import { Container } from "@/components/ui/Container";
import { FooterLogo } from "@/components/ui/Logo";

/** Peacock footer with the stacked logo reversed to Ivory. Lists only implemented destinations. */
export function SiteFooter() {
  const groups = footerGroups
    .map((g) => ({ ...g, links: g.links.filter((l) => l.live) }))
    .filter((g) => g.links.length > 0);
  return (
    <footer data-surface="peacock" className="mt-24 bg-peacock text-ivory">
      <Container className="grid gap-12 py-12 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-col gap-4">
          <FooterLogo />
          <p className="type-label measure text-ivory">
            Handloom sarees and ethnic wear, by weave, region and maker.
          </p>
        </div>
        {groups.length > 0 ? (
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g.title}>
                <h2 className="type-body mb-3 font-semibold">{g.title}</h2>
                <ul className="flex flex-col gap-1">
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="type-label inline-block py-2 text-ivory underline">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        ) : null}
      </Container>
      <Container className="border-t border-gold py-4">
        <p className="type-label text-ivory">
          © {new Date().getFullYear()} HandloomHaat. Demo store: makers are fictional; payment and delivery are simulated.
        </p>
      </Container>
    </footer>
  );
}

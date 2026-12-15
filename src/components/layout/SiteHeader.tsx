import Link from "next/link";
import { headerLinks } from "@/config/navigation";
import { Container } from "@/components/ui/Container";
import { HeaderLogo } from "@/components/ui/Logo";

const linkClass = "type-body rounded-control px-2 py-2 font-medium text-peacock no-underline hover:underline";

/** Warm Ivory header: logo, then the navigation links that exist so far. */
export function SiteHeader() {
  const links = headerLinks.filter((l) => l.live);
  return (
    <header className="border-b border-gold bg-ivory">
      <Container className="flex items-center justify-between gap-6 py-3">
        <HeaderLogo />
        {links.length > 0 ? (
          <>
            <nav aria-label="Main" className="hidden items-center gap-2 lg:flex">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className={linkClass}>
                  {l.label}
                </Link>
              ))}
            </nav>
            {/* Mobile: the same links collapse into a menu. */}
            <details className="relative lg:hidden">
              <summary className="type-body flex min-h-11 cursor-pointer items-center rounded-control border border-peacock px-4 font-semibold text-peacock">
                Menu
              </summary>
              <nav
                aria-label="Main"
                className="absolute right-0 z-40 mt-2 flex w-56 flex-col rounded-panel border border-field-border bg-ivory p-2 shadow-float"
              >
                {links.map((l) => (
                  <Link key={l.href} href={l.href} className={`${linkClass} min-h-11`}>
                    {l.label}
                  </Link>
                ))}
              </nav>
            </details>
          </>
        ) : null}
      </Container>
    </header>
  );
}

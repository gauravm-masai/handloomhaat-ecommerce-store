import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import type { NavColumn } from "@/modules/content/nav";
import { getStrings } from "@/modules/content/strings";

/** A section page: its title and the ways into the catalogue under it. */
export async function LinkIndex({ titleKey, groups }: { titleKey: string; groups: NavColumn[] }) {
  const s = await getStrings();
  const title = s.text(titleKey);
  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("listing.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: title }]} />
      <h1 className="type-page-title mb-6 text-peacock">{title}</h1>
      {groups.length === 0 ? <p className="type-body">{s.text("index.empty")}</p> : null}
      <div className="flex flex-col gap-8">
        {groups.map((group) => (
          <section key={group.heading} className="flex flex-col gap-3">
            {group.heading ? (
              <h2 className="type-section text-peacock">
                {group.headingHref ? (
                  <Link href={group.headingHref} className="text-peacock hover:underline">
                    {group.heading}
                    {group.headingCount !== undefined ? <span className="type-body ml-2 font-normal">({group.headingCount})</span> : null}
                  </Link>
                ) : (
                  group.heading
                )}
              </h2>
            ) : null}
            {group.links.length > 0 ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {group.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="type-body flex min-h-16 items-center rounded-panel border border-field-border bg-ivory px-4 py-3 font-semibold text-peacock no-underline hover:bg-sage">
                    {l.label}
                    {l.count !== undefined ? <span className="ml-2 font-normal">({l.count})</span> : null}
                  </Link>
                </li>
              ))}
            </ul> : null}
          </section>
        ))}
      </div>
    </Container>
  );
}

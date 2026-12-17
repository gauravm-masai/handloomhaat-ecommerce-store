import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmSubmit } from "@/components/account/ConfirmSubmit";
import { MeasurementForm } from "@/components/account/MeasurementForm";
import { Notice } from "@/components/account/Notice";
import { ButtonLink } from "@/components/ui/Button";
import { getShopperId } from "@/lib/session";
import { deleteProfileAction } from "@/modules/account/actions";
import { quartersToInches } from "@/modules/account/rules";
import { listMeasurementProfiles } from "@/modules/account/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Measurements" };

const NOTICES = ["profile-saved", "profile-removed", "profile-in-bag", "profile-missing"] as const;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const action = "type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4";

export default async function MeasurementsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/measurements");
  const [s, profiles] = await Promise.all([getStrings(), listMeasurementProfiles(customerId)]);
  const copy = s.group("acct");
  const edit = one(q.edit);

  if (edit) {
    const current = edit === "new" ? null : profiles.find((p) => p.id === edit);
    if (edit === "new" || current) {
      return (
        <section aria-labelledby="profile-form">
          <h2 id="profile-form" className="type-section mb-5 text-peacock">
            {s.text(current ? "acct.measurements.form.edit" : "acct.measurements.form.add")}
          </h2>
          <MeasurementForm
            copy={copy}
            initial={current ? { id: current.id, version: current.version, name: current.label, inches: Object.fromEntries(Object.entries(current.measurements).map(([k, v]) => [k, quartersToInches(v)])) } : null}
          />
        </section>
      );
    }
  }

  return (
    <section aria-labelledby="measurements">
      <Notice s={s} code={one(q.notice)} allowed={NOTICES} />
      <h2 id="measurements" className="type-section mb-2 text-peacock">
        {s.text("acct.measurements.title")}
      </h2>
      <p className="type-body measure mb-5">{s.text("acct.measurements.intro")}</p>
      {profiles.length === 0 ? <p className="type-body mb-5 rounded-panel bg-sage p-6">{s.text("acct.measurements.empty")}</p> : null}
      <ul>
        {profiles.map((p) => (
          <li key={p.id} className="border-b border-field-border py-5">
            <h3 className="type-body font-semibold text-peacock">{p.label}</h3>
            <p className="type-body">
              {s.text("acct.measurements.summary", {
                bust: quartersToInches(p.measurements.bust ?? 0),
                waist: quartersToInches(p.measurements.waist ?? 0),
                shoulder: quartersToInches(p.measurements.shoulder ?? 0),
              })}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <Link href={`/account/measurements?edit=${p.id}`} className={action}>
                {s.text("acct.measurements.view")}
              </Link>
              <form action={deleteProfileAction}>
                <input type="hidden" name="id" value={p.id} />
                <ConfirmSubmit label={s.text("acct.measurements.delete")} question={s.text("acct.measurements.delete.confirm")} className={action} />
              </form>
            </div>
          </li>
        ))}
      </ul>
      <ButtonLink href="/account/measurements?edit=new" variant="secondary" className="mt-6">
        {s.text("acct.measurements.add")}
      </ButtonLink>
    </section>
  );
}

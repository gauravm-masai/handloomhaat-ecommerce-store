import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmSubmit } from "@/components/account/ConfirmSubmit";
import { MeasurementForm } from "@/components/account/MeasurementForm";
import { MeasurementGuide } from "@/components/account/MeasurementGuide";
import { Notice } from "@/components/account/Notice";
import { ButtonLink } from "@/components/ui/Button";
import { getShopperId } from "@/lib/session";
import { deleteProfileAction } from "@/modules/account/actions";
import { quartersToInches, readUnit, showQuarters } from "@/modules/account/rules";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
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
  const unit = readUnit(q.unit);

  if (edit) {
    const current = edit === "new" ? null : profiles.find((p) => p.id === edit);
    if (edit === "new" || current) {
      return (
        <section aria-labelledby="profile-form">
          <h2 id="profile-form" className="type-section mb-5 text-peacock">
            {s.text(current ? "acct.measurements.form.edit" : "acct.measurements.form.add")}
          </h2>
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
            <MeasurementForm
              copy={copy}
              unit={unit}
              initial={current ? { id: current.id, version: current.version, name: current.label, inches: Object.fromEntries(Object.entries(current.measurements).map(([k, v]) => [k, quartersToInches(v)])) } : null}
            />
            <MeasurementGuide
              title={s.text("acct.measurements.guide.title")}
              intro={s.text("acct.measurements.guide.intro")}
              alt={s.text("acct.measurements.guide.alt")}
              tip={s.text("acct.measurements.guide.tip")}
              labels={MEASUREMENT_FIELDS.map((f) => s.text(`acct.m.${f.key}.label`))}
              steps={MEASUREMENT_FIELDS.map((f) => s.text(`acct.measurements.guide.${f.key}`))}
            />
          </div>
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
      <p className="type-body measure mb-3">{s.text("acct.measurements.intro")}</p>
      <p className="type-label mb-5 flex flex-wrap items-center gap-x-3">
        <span className="font-medium">{s.text("acct.measurements.unit.label")}</span>
        {(["in", "cm"] as const).map((u) => (
          <Link key={u} href={u === "in" ? "/account/measurements" : "/account/measurements?unit=cm"} aria-current={unit === u ? "true" : undefined} className={`inline-flex min-h-11 items-center px-2 underline underline-offset-4 ${unit === u ? "font-semibold text-ink" : "text-peacock"}`}>
            {s.text(`acct.measurements.unit.name.${u}`)}
          </Link>
        ))}
      </p>
      {profiles.length === 0 ? <p className="type-body mb-5 rounded-panel bg-sage p-6">{s.text("acct.measurements.empty")}</p> : null}
      <ul>
        {profiles.map((p) => (
          <li key={p.id} className="border-b border-field-border py-5">
            <h3 className="type-body font-semibold text-peacock">{p.label}</h3>
            <p className="type-body">
              {s.text(unit === "cm" ? "acct.measurements.summary.cm" : "acct.measurements.summary", {
                bust: showQuarters(p.measurements.bust ?? 0, unit),
                waist: showQuarters(p.measurements.waist ?? 0, unit),
                shoulder: showQuarters(p.measurements.shoulder ?? 0, unit),
              })}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <Link href={`/account/measurements?edit=${p.id}${unit === "cm" ? "&unit=cm" : ""}`} className={action}>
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
      <ButtonLink href={unit === "cm" ? "/account/measurements?edit=new&unit=cm" : "/account/measurements?edit=new"} variant="secondary" className="mt-6">
        {s.text("acct.measurements.add")}
      </ButtonLink>
    </section>
  );
}

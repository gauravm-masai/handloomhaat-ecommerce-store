import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PreferencesForm } from "@/components/account/PreferencesForm";
import { getShopperId } from "@/lib/session";
import { getConsents } from "@/modules/account/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Communication & consent" };

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export default async function PreferencesPage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/preferences");
  const [s, consents] = await Promise.all([getStrings(), getConsents(customerId)]);
  if (!consents) redirect("/login?next=/account/preferences");
  return (
    <section aria-labelledby="prefs">
      <h2 id="prefs" className="type-section mb-2 text-peacock">
        {s.text("acct.prefs.title")}
      </h2>
      <p className="type-body measure mb-5">{s.text("acct.prefs.intro")}</p>
      <PreferencesForm
        copy={s.group("acct")}
        choices={[
          { name: "marketing", on: consents.marketing, since: null },
          { name: "ai", on: consents.ai, since: consents.aiAt ? day.format(consents.aiAt) : null },
          { name: "tryOn", on: consents.tryOn, since: consents.tryOnAt ? day.format(consents.tryOnAt) : null },
        ]}
      />
    </section>
  );
}

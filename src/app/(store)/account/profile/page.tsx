import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/AccountForms";
import { getShopperId } from "@/lib/session";
import { getAccountSummary } from "@/modules/auth/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/profile");
  const [s, account] = await Promise.all([getStrings(), getAccountSummary(customerId)]);
  if (!account) redirect("/login?next=/account/profile");
  return (
    <section aria-labelledby="profile">
      <h2 id="profile" className="type-section mb-5 text-peacock">
        {s.text("auth.account.profile.title")}
      </h2>
      <ProfileForm copy={s.group("auth")} name={account.name} email={account.email} birthDate={account.birthDate} />
      <aside aria-labelledby="corrections" className="mt-8 max-w-xl rounded-panel bg-sage p-5">
        <h3 id="corrections" className="type-body font-semibold text-peacock">
          {s.text("acct.profile.correction.title")}
        </h3>
        <p className="type-body mt-1">{s.text("acct.profile.correction.body")}</p>
        <Link href="/help" className="type-body mt-2 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
          {s.text("acct.profile.correction.cta")}
        </Link>
      </aside>
    </section>
  );
}

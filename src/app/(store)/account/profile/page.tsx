import type { Metadata } from "next";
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
    </section>
  );
}

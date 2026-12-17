import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CloseForm, PasswordForm } from "@/components/account/AccountForms";
import { getShopperId } from "@/lib/session";
import { eraseAfterYears } from "@/modules/auth/service";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Password & security" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/security");
  const [s, years] = await Promise.all([getStrings(), eraseAfterYears()]);
  const copy = s.group("auth");
  return (
    <div>
      {notice === "password" ? (
        <p role="status" className="type-body mb-5 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {s.text("auth.account.password.done")}
        </p>
      ) : null}
      <section aria-labelledby="password">
        <h2 id="password" className="type-section mb-2 text-peacock">
          {s.text("auth.account.password.title")}
        </h2>
        <p className="type-body measure mb-5">{s.text("acct.security.intro")}</p>
        <PasswordForm copy={copy} />
      </section>
      <section aria-labelledby="close" className="mt-10 border-t border-field-border pt-8">
        <h2 id="close" className="type-section mb-5 text-peacock">
          {s.text("auth.account.close.title")}
        </h2>
        <p className="type-body measure mb-5">{s.text("auth.account.close.warning", { years })}</p>
        <CloseForm copy={copy} />
      </section>
    </div>
  );
}

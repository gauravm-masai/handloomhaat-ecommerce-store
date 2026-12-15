import type { Metadata } from "next";
import Link from "next/link";
import { AuthPage } from "@/components/auth/AuthPage";
import { ResetForm } from "@/components/auth/RecoveryForms";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
// The link carries a secret, so it is never passed on in a Referer header.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const s = await getStrings();
  return (
    <AuthPage title={s.text("auth.reset.title")}>
      {token ? (
        <ResetForm copy={s.group("auth")} token={token} signInHref="/login" forgotHref="/forgot-password" />
      ) : (
        <div className="flex flex-col gap-5">
          <p role="alert" className="type-body rounded-control border-2 border-error p-3 text-error">
            {s.text("auth.reset.invalid")}
          </p>
          <Link href="/forgot-password" className="type-body text-action underline underline-offset-4">
            {s.text("auth.reset.again")}
          </Link>
        </div>
      )}
    </AuthPage>
  );
}

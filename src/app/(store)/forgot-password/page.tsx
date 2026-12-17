import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/AuthPage";
import { ForgotForm } from "@/components/auth/RecoveryForms";
import { safeReturnPath } from "@/modules/auth/rules";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Forgot your password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  // Carry the shopper's original destination through, so signing in afterwards still lands there.
  const signInHref = next ? `/login?next=${encodeURIComponent(safeReturnPath(next))}` : "/login";
  const s = await getStrings();
  return (
    <AuthPage title={s.text("auth.forgot.title")} intro={s.text("auth.forgot.intro")}>
      <ForgotForm copy={s.group("auth")} signInHref={signInHref} />
    </AuthPage>
  );
}

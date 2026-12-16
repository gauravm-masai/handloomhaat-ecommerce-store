import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/AuthPage";
import { ForgotForm } from "@/components/auth/RecoveryForms";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Forgot your password" };

export default async function ForgotPasswordPage() {
  const s = await getStrings();
  return (
    <AuthPage title={s.text("auth.forgot.title")} intro={s.text("auth.forgot.intro")}>
      <ForgotForm copy={s.group("auth")} signInHref="/login" />
    </AuthPage>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth/AuthPage";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { SignInForm } from "@/components/auth/SignInForm";
import { getShopperId } from "@/lib/session";
import { istDate, safeReturnPath } from "@/modules/auth/rules";
import { getStrings } from "@/modules/content/strings";

// A private, per-visitor page: never built ahead of time or shared.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

/**
 * Sign in, or create an account with ?mode=register. `next` is where to go after:
 * it is checked against the routes we allow, and My Account is the default.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string }> }) {
  const { next, mode } = await searchParams;
  const target = safeReturnPath(next);
  // Someone already signed in has no use for this page.
  if (await getShopperId()) redirect(target);

  const s = await getStrings();
  const copy = s.group("auth");
  const query = (m?: string) => {
    const p = new URLSearchParams();
    if (next) p.set("next", target);
    if (m) p.set("mode", m);
    const q = p.toString();
    return `/login${q ? `?${q}` : ""}`;
  };

  if (mode === "register") {
    return (
      <AuthPage title={s.text("auth.register.title")} intro={s.text("auth.register.intro")}>
        <RegisterForm copy={copy} next={target} today={istDate(new Date())} signInHref={query()} />
      </AuthPage>
    );
  }
  return (
    <AuthPage title={s.text("auth.signin.title")} intro={s.text("auth.signin.intro")}>
      <SignInForm copy={copy} next={target} registerHref={query("register")} forgotHref="/forgot-password" />
    </AuthPage>
  );
}

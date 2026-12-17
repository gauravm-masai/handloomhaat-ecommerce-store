import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth/AuthPage";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { SignInForm } from "@/components/auth/SignInForm";
import { getShopperId } from "@/lib/session";
import { istDate, safeReturnPath, signInReason } from "@/modules/auth/rules";
import { ERROR_COPY } from "@/lib/error-copy";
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

  // A sign-in cookie that no longer opens a session means it ended or expired: say so,
  // rather than leaving a shopper wondering why they were sent here. Guests see nothing.
  const expired = (await cookies()).getAll().some((c) => /hh-shopper.*session_token/.test(c.name));
  const notice = expired ? (
    <div role="status" className="mt-4 rounded-panel border-l-4 border-madder bg-parchment p-4">
      <h2 className="type-section text-peacock">{ERROR_COPY.expired.heading}</h2>
      <p className="type-body mt-1">{ERROR_COPY.expired.body}</p>
      <Link href="/products" className="type-body mt-2 inline-block font-semibold underline">
        {ERROR_COPY.expired.guest}
      </Link>
    </div>
  ) : null;

  const s = await getStrings();
  const copy = s.group("auth");
  const query = (m?: string) => {
    const p = new URLSearchParams();
    if (next) p.set("next", target);
    if (m) p.set("mode", m);
    const q = p.toString();
    return `/login${q ? `?${q}` : ""}`;
  };

  // The wording follows what the shopper was trying to do; with no clear intent the general text stays.
  const reason = next ? signInReason(target) : null;
  const intro = (m: "signin" | "register") => (reason ? s.text(`auth.reason.${reason}.${m}`) : s.text(`auth.${m}.intro`));

  if (mode === "register") {
    return (
      <AuthPage title={s.text("auth.register.title")} notice={notice} intro={intro("register")}>
        <RegisterForm copy={copy} next={target} today={istDate(new Date())} signInHref={query()} />
      </AuthPage>
    );
  }
  return (
    <AuthPage title={s.text("auth.signin.title")} notice={notice} intro={intro("signin")}>
      <SignInForm copy={copy} next={target} registerHref={query("register")} forgotHref={next ? `/forgot-password?next=${encodeURIComponent(target)}` : "/forgot-password"} />
    </AuthPage>
  );
}

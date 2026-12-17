// Plain rules for shopper accounts. No database, so they are tested directly.

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
/** Ten failures in a row pause that account for fifteen minutes (PRD-02 J08). */
export const MAX_FAILED_SIGN_INS = 10;
export const LOCK_MINUTES = 15;
export const RESET_LINK_MINUTES = 30;
/** A customer session lasts at most this long from the day they signed in. */
export const SESSION_DAYS = 30;

// Passwords people choose most often. Compared after lower-casing, so "Password1" is caught too.
// This is a short built-in list; a larger one can replace it without changing callers.
const COMMON = new Set(
  (
    "password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword 12345678 123456789 1234567890 " +
    "11111111 00000000 87654321 qwertyui qwerty123 qwertyuiop qwerty12 1q2w3e4r 1qaz2wsx abc12345 abcd1234 abcdefgh " +
    "iloveyou iloveyou1 letmein1 welcome1 welcome123 admin123 administrator monkey123 dragon123 sunshine1 princess1 " +
    "football1 baseball1 master123 shadow123 superman1 trustno1 changeme changeme1 handloom handloom1 handloomhaat " +
    "india123 india@123 bharat123 saree123 sachin10 krishna123 ganesh123 shiva123 mumbai123 delhi123 test1234 guest1234 " +
    "asdfghjk asdf1234 zxcvbnm1 zxcvbnm123 pass1234 pass@123 pass@1234 abc@1234 abcd@1234 admin@123 user1234 login123"
  ).split(" "),
);

export type PasswordProblem = "short" | "long" | "common";

/** Returns what is wrong with a password, or null when it is acceptable. */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "short";
  if (password.length > MAX_PASSWORD_LENGTH) return "long";
  if (COMMON.has(password.toLowerCase())) return "common";
  // One repeated character ("aaaaaaaa") is as weak as a listed password.
  if (new Set(password).size === 1) return "common";
  return null;
}

/** One spelling of an email for lookups and uniqueness: trimmed and lower case. */
export const canonicalEmail = (raw: string) => raw.trim().toLowerCase();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);

// Where a shopper may be sent after signing in. Anything else goes to My Account,
// so a crafted link can never carry someone to another site or a private route they did not ask for.
const RETURN_PREFIXES = ["/products", "/cart", "/checkout", "/account/orders", "/account", "/collections", "/weavers", "/lookbook", "/stories", "/weaves", "/account/wishlist", "/membership", "/offers", "/stylist", "/try-on", "/reviews", "/help"];
export const DEFAULT_RETURN = "/account";

/** A same-site destination from the `next` parameter, or My Account when it is missing or not allowed. */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next || next.length > 500) return DEFAULT_RETURN;
  // Must be one slash then a path: not "//host", not "/\host", no control characters.
  if (!next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f]/.test(next)) return DEFAULT_RETURN;
  const path = next.split(/[?#]/)[0];
  if (path === "/") return next;
  const allowed = RETURN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
  return allowed ? next : DEFAULT_RETURN;
}

/** Why a shopper is being asked to sign in, taken from where they were going. Each name has its own wording in the database (auth.reason.*). */
export type SignInReason =
  | "bag" | "checkout" | "wishlist" | "orders" | "returns" | "addresses" | "measurements" | "settings"
  | "account" | "membership" | "offers" | "stylist" | "tryon" | "customise" | "reviews" | "help";

// The first match wins, so the specific paths come before "/account".
const REASONS: [prefix: string, reason: SignInReason][] = [
  ["/cart", "bag"], ["/checkout", "checkout"],
  ["/account/wishlist", "wishlist"], ["/account/orders", "orders"], ["/account/returns", "returns"],
  ["/account/addresses", "addresses"], ["/account/measurements", "measurements"],
  ["/account/profile", "settings"], ["/account/security", "settings"], ["/account/preferences", "settings"],
  ["/account", "account"], ["/membership", "membership"], ["/offers", "offers"],
  ["/stylist", "stylist"], ["/try-on", "tryon"], ["/reviews", "reviews"], ["/help", "help"],
];

/** The reason for a checked return path (see safeReturnPath), or null when the path says nothing about intent. */
export function signInReason(path: string): SignInReason | null {
  const clean = path.split(/[?#]/)[0];
  if (/^\/products\/[^/]+\/customise$/.test(clean)) return "customise";
  if (/^\/products\/[^/]+\/reviews$/.test(clean)) return "reviews";
  return REASONS.find(([p]) => clean === p || clean.startsWith(`${p}/`))?.[1] ?? null;
}

export type BirthDateProblem = "invalid" | "future";

/** A calendar date typed as YYYY-MM-DD. The year must be after 1900 and the date not in the future (IST). */
export function parseBirthDate(value: string, today: string): { ok: true; date: Date } | { ok: false; problem: BirthDateProblem } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return { ok: false, problem: "invalid" };
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!real || year < 1900) return { ok: false, problem: "invalid" };
  if (value > today) return { ok: false, problem: "future" };
  return { ok: true, date };
}

/** Today's calendar date in India, as YYYY-MM-DD. Calendar rules follow IST, not the server's zone. */
export function istDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The date `years` after an IST date (29 February moves to 1 March when the target year has none). */
export function addYears(isoDate: string, years: number): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = new Date(Date.UTC(y + years, m - 1, d));
  return target;
}

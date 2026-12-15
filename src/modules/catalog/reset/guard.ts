// The reset empties the catalogue, so it refuses to run anywhere except the
// development database. Several independent checks must all pass, and the
// operator must type the Supabase project reference to confirm.

import { UserError } from "../import/errors";

export type Env = Record<string, string | undefined>;

const REF = /([a-z]{20})/;

/** The 20-letter project reference inside a Supabase address or connection string. */
export function projectRef(value: string | undefined): string | null {
  if (!value) return null;
  return REF.exec(value)?.[1] ?? null;
}

/** First and last two letters, so the operator can tell which project without the full value being printed. */
export const maskRef = (ref: string): string => `${ref.slice(0, 2)}…${ref.slice(-2)}`;

export type GuardResult = { ref: string; masked: string };

/**
 * Throws a UserError that says which rule failed. Returns the project
 * reference when every rule passes.
 *
 * Rules:
 *  1. APP_ENV is exactly "development" (an explicit opt-in in .env).
 *  2. Not running on the hosting platform and NODE_ENV is not production.
 *  3. The database, the direct database connection and the storage address
 *     are all the same Supabase project.
 *  4. That project is not the one named in PRODUCTION_PROJECT_REF (when set).
 *  5. The operator typed the project reference (--confirm) exactly.
 */
export function assertDevelopment(env: Env, confirm: string | undefined): GuardResult {
  if (env.APP_ENV !== "development") {
    throw new UserError('refused: set APP_ENV=development in .env to say this is the development database');
  }
  if (env.NODE_ENV === "production" || env.VERCEL || env.VERCEL_ENV) {
    throw new UserError("refused: this looks like a production or hosted environment");
  }
  const refs = {
    DATABASE_URL: projectRef(env.DATABASE_URL),
    DIRECT_URL: projectRef(env.DIRECT_URL),
    SUPABASE_URL: projectRef(env.SUPABASE_URL),
  };
  const missing = Object.entries(refs).filter(([, ref]) => ref === null).map(([name]) => name);
  if (missing.length) throw new UserError(`refused: could not read a Supabase project from ${missing.join(", ")}`);
  const unique = new Set(Object.values(refs));
  if (unique.size !== 1) {
    throw new UserError("refused: DATABASE_URL, DIRECT_URL and SUPABASE_URL do not point at the same Supabase project");
  }
  const ref = refs.SUPABASE_URL as string;
  if (env.PRODUCTION_PROJECT_REF && projectRef(env.PRODUCTION_PROJECT_REF) === ref) {
    throw new UserError("refused: this is the project named in PRODUCTION_PROJECT_REF");
  }
  if (confirm !== ref) {
    throw new UserError(
      `not confirmed: run again with --confirm <project reference>. The reference is the first part of SUPABASE_URL (it starts ${maskRef(ref)})`,
    );
  }
  return { ref, masked: maskRef(ref) };
}

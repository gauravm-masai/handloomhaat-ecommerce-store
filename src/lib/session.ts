import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getDb } from "@/lib/db";
import { getAuth } from "@/modules/auth/auth";
import { SESSION_DAYS } from "@/modules/auth/rules";

const MAX_AGE_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

/**
 * The signed-in shopper's ID, or null for a guest. The ID comes only from the
 * session cookie checked against the database, never from the browser's request.
 * Checked on every call: a closed account, a signed-out session or one older than
 * 30 days since sign-in all read as a guest at once.
 */
export const getShopperId = cache(async (): Promise<string | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  if (Date.now() - new Date(session.session.createdAt).getTime() > MAX_AGE_MS) return null;
  const customer = await getDb().customer.findUnique({ where: { id: session.user.id }, select: { status: true } });
  return customer?.status === "ACTIVE" ? session.user.id : null;
});

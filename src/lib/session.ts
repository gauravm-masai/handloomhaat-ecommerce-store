import "server-only";
import { createHash } from "node:crypto";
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
const getShopperSession = cache(async (): Promise<{ customerId: string; sessionId: string } | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  if (Date.now() - new Date(session.session.createdAt).getTime() > MAX_AGE_MS) return null;
  const customer = await getDb().customer.findUnique({ where: { id: session.user.id }, select: { status: true } });
  return customer?.status === "ACTIVE" ? { customerId: session.user.id, sessionId: session.session.id } : null;
});

export const getShopperId = async (): Promise<string | null> => (await getShopperSession())?.customerId ?? null;

/**
 * Which visit the browser's own temporary lists belong to. It changes on sign-in,
 * sign-out, expiry and account switch, and names neither the shopper nor the session.
 */
export const getVisitKey = async (): Promise<string> => {
  const session = await getShopperSession();
  return session ? createHash("sha256").update(session.sessionId).digest("base64url").slice(0, 16) : "guest";
};

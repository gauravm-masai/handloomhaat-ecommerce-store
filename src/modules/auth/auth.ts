import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, SESSION_DAYS } from "./rules";

// The shopper sign-in. Staff get their own, separate instance later, with its own
// tables and cookie name, so a shopper session can never open a staff page.
// There is no public /api/auth route: every sign-in goes through a server action
// in actions.ts, which adds the lock-out and the generic failure messages.

const DAY = 60 * 60 * 24;

function create() {
  return betterAuth({
    appName: "HandloomHaat",
    baseURL: process.env.APP_URL ?? "http://localhost:3000",
    secret: process.env.AUTH_SECRET,
    database: prismaAdapter(getDb(), { provider: "postgresql" }),
    // Better Auth's "user", "session", "account" and "verification" are our shopper tables.
    user: {
      modelName: "customer",
      additionalFields: {
        birthDate: { type: "date", required: true, input: true },
      },
    },
    session: { modelName: "customerSession", expiresIn: SESSION_DAYS * DAY, updateAge: DAY },
    account: { modelName: "customerAccount" },
    verification: { modelName: "customerVerification" },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      autoSignIn: true,
    },
    advanced: {
      cookiePrefix: "hh-shopper",
      // The tables use database-made UUIDs.
      database: { generateId: "uuid" },
    },
    databaseHooks: {
      session: {
        create: {
          // A closed account can never get a new session, whatever path asks for one.
          before: async (session) => {
            const customer = await getDb().customer.findUnique({ where: { id: session.userId }, select: { status: true } });
            if (!customer || customer.status !== "ACTIVE") return false;
            return { data: session };
          },
        },
      },
    },
    // nextCookies must be last so cookies set during a server action reach the browser.
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof create>;
const holder = globalThis as unknown as { shopperAuth?: Auth };

/** Created on first use, so a build does not need a database. */
export function getAuth(): Auth {
  holder.shopperAuth ??= create();
  return holder.shopperAuth;
}

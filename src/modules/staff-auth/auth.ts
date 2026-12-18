import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import { STAFF_ABSOLUTE_MS } from "@/modules/access/policy";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/modules/auth/rules";

// Internal sign-in: its own tables and cookie, so a shopper session can never open a
// staff page. There is no public /api/auth route and no sign-up.

export const STAFF_COOKIE_PREFIX = "hh-staff";

function create() {
  return betterAuth({
    appName: "HandloomHaat Staff",
    baseURL: process.env.APP_URL ?? "http://localhost:3000",
    secret: process.env.AUTH_SECRET,
    database: prismaAdapter(getDb(), { provider: "postgresql" }),
    user: { modelName: "staffUser" },
    // The cookie lasts the eight-hour maximum. The 30 minutes of idleness is checked in service.ts.
    session: { modelName: "staffSession", expiresIn: STAFF_ABSOLUTE_MS / 1000, disableSessionRefresh: true },
    account: { modelName: "staffAccount" },
    verification: { modelName: "staffVerification" },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    advanced: { cookiePrefix: STAFF_COOKIE_PREFIX, database: { generateId: "uuid" } },
    databaseHooks: {
      session: {
        create: {
          // Only an active human, or the Mail Outbox account, can ever hold a staff session: never an AI identity.
          before: async (session) => {
            const staff = await getDb().staffUser.findUnique({ where: { id: session.userId }, select: { status: true, kind: true } });
            if (!staff || staff.status !== "ACTIVE" || (staff.kind !== "HUMAN" && staff.kind !== "OUTBOX")) return false;
            return { data: session };
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof create>;
const holder = globalThis as unknown as { staffAuth?: Auth };

export function getStaffAuth(): Auth {
  holder.staffAuth ??= create();
  return holder.staffAuth;
}

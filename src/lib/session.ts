import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";

// TEMPORARY. Sign-in (Better Auth) is a later item. Until then, a shopper exists
// only when ALLOW_DEMO_SHOPPER=1 is set in a local env file: everyone then shares
// one demo customer. Without it (such as on the live site) nobody is signed in,
// so the bag asks guests to sign in and one visitor can never see another's bag.
// Replace the body of getShopperId with the real session lookup; callers stay as they are.
const DEMO_EMAIL = "demo.shopper@handloomhaat.invalid";

/** The signed-in shopper's ID, or null for a guest. Never read an ID from the browser. */
export const getShopperId = cache(async (): Promise<string | null> => {
  if (process.env.ALLOW_DEMO_SHOPPER !== "1") return null;
  const customer = await getDb().customer.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: { email: DEMO_EMAIL, name: "Demo Shopper", birthDate: new Date("1990-01-01") },
    select: { id: true },
  });
  return customer.id;
});

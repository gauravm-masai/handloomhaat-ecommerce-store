// A database client for browser tests, which run outside the app and so cannot
// import the server-only client in src/lib/db.ts.
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

let client: PrismaClient | undefined;
export function testDb(): PrismaClient {
  client ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  return client;
}

import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Reused across hot reloads so development does not exhaust connections.
const cache = globalThis as unknown as { prisma?: PrismaClient };

// Created on first use, so a build does not need a database.
export function getDb(): PrismaClient {
  if (cache.prisma) return cache.prisma;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  cache.prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    // Prisma stops a transaction after 5 seconds. Checkout does many queries in one, and over a remote database that is not enough.
    transactionOptions: { maxWait: 10_000, timeout: 30_000 },
  });
  return cache.prisma;
}

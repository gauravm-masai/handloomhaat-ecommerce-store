import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");

try {
  const db = getDb();
  await db.$queryRaw`SELECT 1`;
  console.log("Database connection: OK");
  await db.$disconnect();
} catch (error) {
  // The error name only: messages can contain the host or user name.
  const reason =
    error instanceof Error && error.message === "DATABASE_URL is not set"
      ? error.message
      : error instanceof Error
        ? error.name
        : "unknown error";
  console.error(`Database connection: FAILED (${reason})`);
  process.exitCode = 1;
}

// Owner-only catalogue commands. Run from the project root:
//   npm run catalog:audit        check the files only (no database, no storage)
//   npm run catalog:dry-run      audit, plus a read-only look at the database and storage
//   npm run catalog:reset        development only: empty the catalogue (asks for confirmation)
//   npm run catalog:import       load or update products; never resets
//   npm run catalog:verify       compare the database and storage with the files
//   npm run catalog:seed-inventory  demo stock levels (development only)
//   npm run catalog:cleanup      remove old catalogue files from storage (asks for confirmation)

import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { UserError } from "../src/modules/catalog/import/errors";
import { formatValidation } from "../src/modules/catalog/import/report";
import { validateCatalogue } from "../src/modules/catalog/import/validate";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: "string", default: "data/catalog" },
    confirm: { type: "string" },
    only: { type: "string" },
    snapshot: { type: "string" },
    "expect-products": { type: "string" },
    "expect-skus": { type: "string" },
    "expect-weavers": { type: "string" },
    "expect-portfolio": { type: "string" },
    "expect-images": { type: "string" },
    "expect-variations": { type: "string" },
    "expect-tryon": { type: "string" },
  },
});

const command = positionals[0];

async function main() {
  const dir = values.dir ?? "data/catalog";
  switch (command) {
    case "audit": {
      const result = await validateCatalogue(dir);
      console.log(formatValidation(result).join("\n"));
      const { checkExpectations } = await import("../src/modules/catalog/import/expect");
      const misses = checkExpectations(result, values);
      for (const miss of misses) console.log(`  EXPECTED ${miss}`);
      if (result.fatal.length || result.plan.rejections.length || misses.length) process.exitCode = 1;
      else console.log("\nAudit passed: every file and row is valid.");
      return;
    }
    default:
      throw new UserError(
        `unknown command "${command ?? ""}". Use audit, dry-run, reset, import, verify, seed-inventory or cleanup.`,
      );
  }
}

main().catch((error: unknown) => {
  // Our own messages are safe to print. For anything else only the error name,
  // because messages can contain the host or user name.
  const reason =
    error instanceof UserError || (error instanceof Error && error.name === "StorageError")
      ? error.message
      : error instanceof Error
        ? error.name
        : "unknown error";
  console.error(`Stopped: ${reason}`);
  process.exitCode = 1;
});

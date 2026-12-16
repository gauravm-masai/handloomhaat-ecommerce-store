// Bulk upload is the owner's script only (J09): nothing the site serves may run it.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(__dirname, "../../src");
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("generated/"));
// What reads the catalogue folder, writes it to the database, or empties the catalogue.
const runsImport = /from "[^"]*(catalog|\.)\/(import\/run|import\/validate|reset\/run)"/;

describe("bulk upload", () => {
  it("is not reachable from any page, route, action or component", () => {
    // The importer's own folder and the owner's checks may use them.
    const served = files.filter((f) => !/^modules\/catalog\/(import|reset)\/|^modules\/catalog\/(dry-run|verify)\.ts$/.test(f));
    expect(served.filter((f) => runsImport.test(readFileSync(path.join(src, f), "utf8")))).toEqual([]);
  });

  it("would be noticed by that check", () => {
    for (const line of ['from "@/modules/catalog/import/run"', 'from "../import/validate"', 'from "../catalog/reset/run"']) expect(line, line).toMatch(runsImport);
  });

  it("has no page or endpoint of its own", () => {
    expect(files.filter((f) => f.startsWith("app/") && /(^|\/)(import|bulk|bulk-upload)\//.test(f))).toEqual([]);
  });
});

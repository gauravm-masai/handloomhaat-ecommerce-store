import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

let outline: Promise<string> | undefined;

/**
 * The India outline, ready to place on the page. It is read from the artwork
 * file once; the stroke follows the surrounding text colour. Decorative: each
 * marker and the state list carry the meaning.
 */
export function getIndiaOutline(): Promise<string> {
  outline ??= readFile(path.join(process.cwd(), "public", "maps", "india-outline.svg"), "utf8").then((svg) =>
    svg
      .replace(/<metadata>[\s\S]*?<\/metadata>/, "")
      .replace(/<title[^>]*>[\s\S]*?<\/title>/, "")
      .replace(' role="img" aria-labelledby="title"', ' aria-hidden="true" focusable="false"')
      .replace("<svg ", '<svg class="block h-auto w-full" '),
  );
  return outline;
}

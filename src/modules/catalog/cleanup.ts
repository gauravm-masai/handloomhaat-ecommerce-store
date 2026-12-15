// Finds catalogue files in storage that the database no longer uses, so they
// can be removed after the new catalogue is verified. Only files under the
// products/ and weavers/ folders are ever considered. Hero pictures, brand and
// editorial artwork and everything else are never examined, and no bucket is
// ever deleted.

import type { MediaStorage, StoredObject } from "@/modules/media/storage";

/** A current-layout key: products|weavers / code / identifier / 24-hex hash / file. */
const CURRENT = /^(products|weavers)\/[^/]+\/[^/]+\/[0-9a-f]{24}\/[^/]+$/;

export const CATALOGUE_FOLDERS = ["products", "weavers"] as const;

export type Classified = {
  /** Used by the database. Kept. */
  referenced: StoredObject[];
  /** The old layout: products/<code>/<file>. Safe to remove once the new catalogue is verified. */
  legacy: StoredObject[];
  /** The new layout but nothing in the database points at it (a failed or abandoned run). */
  orphaned: StoredObject[];
};

export function classify(objects: StoredObject[], referencedKeys: Set<string>): Classified {
  const result: Classified = { referenced: [], legacy: [], orphaned: [] };
  for (const object of objects) {
    if (referencedKeys.has(object.key)) result.referenced.push(object);
    else if (CURRENT.test(object.key)) result.orphaned.push(object);
    else result.legacy.push(object);
  }
  return result;
}

export async function listCatalogueObjects(storage: MediaStorage, bucket: "public" | "masters"): Promise<StoredObject[]> {
  const all: StoredObject[] = [];
  for (const folder of CATALOGUE_FOLDERS) all.push(...(await storage.walk(bucket, folder)));
  return all;
}

/** What else sits in the bucket root, shown as "not touched". */
export async function otherFolders(storage: MediaStorage, bucket: "public" | "masters"): Promise<string[]> {
  const top = await storage.walk(bucket, "");
  const names = new Set(top.map((o) => o.key.split("/")[0] ?? ""));
  return [...names].filter((n) => n && !(CATALOGUE_FOLDERS as readonly string[]).includes(n)).sort();
}

export const totalBytes = (objects: StoredObject[]): number => objects.reduce((n, o) => n + o.size, 0);

"use server";

// The browser sends only what was typed or ticked. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { requireStaff } from "@/modules/staff-auth/session";
import { saveProduct, type SaveResult } from "./editor";
import { setPublished, type PublishResult } from "./publish";
import { removeCategory, removeCollection, saveCategory, saveCollection, type TaxonomyResult } from "./taxonomy";

type Refused = { ok: false; problem: "denied" | "server" };
export type CatalogActionResult = TaxonomyResult | Refused;

async function run<T>(work: (actorId: string) => Promise<T>): Promise<T | Refused> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // Menus, listings and product pages all read categories and collections.
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error(`catalog action failed (${error instanceof Error ? error.name : "unknown"})`);
    return { ok: false, problem: "server" };
  }
}

export async function saveCategoryAction(categoryId: string | null, input: { name: string; parentId: string | null; productIds: string[] }) {
  return run((actor) => saveCategory(actor, categoryId, input));
}
export async function removeCategoryAction(categoryId: string, moveTo: string | null) {
  return run((actor) => removeCategory(actor, String(categoryId), moveTo));
}
export async function saveCollectionAction(collectionId: string | null, input: { name: string; productIds: string[] }) {
  return run((actor) => saveCollection(actor, collectionId, input));
}
export async function saveProductAction(productId: string | null, version: number, input: unknown) {
  return run<SaveResult>((actor) => saveProduct(actor, productId, Number(version), input));
}
export async function setPublishedAction(productId: string, version: number, publish: boolean) {
  return run<PublishResult>((actor) => setPublished(actor, String(productId), Number(version), publish === true));
}
export async function removeCollectionAction(collectionId: string) {
  return run((actor) => removeCollection(actor, String(collectionId)));
}

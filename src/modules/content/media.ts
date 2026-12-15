// Public address of a picture in the catalogue bucket. Product photos, hero
// pictures and maker studies all live there under their own folder.

export const CATALOG_BUCKET = "handloomhaat-catalog";

export function mediaUrl(objectKey: string, base = process.env.SUPABASE_URL): string {
  if (!base) throw new Error("SUPABASE_URL is not set");
  const key = objectKey.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${CATALOG_BUCKET}/${key}`;
}

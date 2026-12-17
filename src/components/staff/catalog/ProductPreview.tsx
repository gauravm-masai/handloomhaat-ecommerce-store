import Link from "next/link";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { formatInr } from "@/lib/money";
import type { EditorImage, EditorProduct } from "@/modules/catalog/staff/editor";
import { FIELD_LABELS, missingPassport, PASSPORT_FIELDS, publishBlockers } from "@/modules/catalog/staff/editor-rules";
import { Note, Panel, textButton } from "../ui";

function Photo({ image, className }: { image: EditorImage | undefined; className: string }) {
  return (
    <span className={`relative block overflow-hidden rounded-control bg-sage ${className}`}>
      {image?.picture ? <CatalogImage src={image.picture.url} srcSet={image.picture.srcSet} alt={image.altText} fill sizes="320px" className="object-cover" /> : null}
    </span>
  );
}

/** The product as a listing card and a detail page. Only details that exist are shown. `draft` marks edits that are not saved yet. */
export function ProductPreview({ product, price, canEdit, draft = false }: { product: EditorProduct; price: number | null | undefined; canEdit: boolean; draft?: boolean }) {
  const cover = product.images.find((i) => i.isCover) ?? product.images[0];
  const tags = [product.weave, product.state, product.fabric].filter(Boolean).join(" · ");
  const maker = product.weaver?.name;
  // Null: no price yet. Undefined: this role may not see prices.
  const priceText = price === undefined ? null : price === null ? "No price yet" : formatInr(price);
  const passport = PASSPORT_FIELDS.filter((f) => product[f]);
  const blockers = publishBlockers({ ...product, weaverId: maker ?? null, photos: product.images.length, hasPricedSku: product.variants.some((v) => v.active) }).map((b) => b.label);
  const gaps = missingPassport(product);

  return (
    <div className="flex flex-col gap-6">
      {draft ? null : (
        <Link href={`/internal/catalog/products/${product.id}`} className={`${textButton} self-start`}>
          ‹ Back to editing
        </Link>
      )}
      <h1 className="type-page-title text-peacock">Preview</h1>
      <Note>{draft ? "Staff preview of your changes, which are not saved yet. Nothing here is live." : "Staff preview of the saved product. It is not a public page."}</Note>
      {canEdit && (blockers.length || gaps.length) ? (
        <Note>
          {blockers.length ? `Needed before publishing: ${blockers.join(", ")}. ` : ""}
          {gaps.length ? `Optional passport details still empty: ${gaps.join(", ")}.` : ""}
        </Note>
      ) : null}

      <section aria-labelledby="preview-listing" className="flex flex-col gap-3">
        <h2 id="preview-listing" className="type-section text-peacock">
          In a listing
        </h2>
        <div className="w-60">
          <Photo image={cover} className="h-75 w-60" />
          <p className="type-body mt-2 font-semibold">{product.name}</p>
          <p className="type-label text-muted">{tags}</p>
          {maker ? <p className="type-label">By {maker}</p> : null}
          {priceText ? <p className="type-label font-semibold">{priceText}</p> : null}
        </div>
      </section>

      <section aria-labelledby="preview-page" className="flex flex-col gap-3">
        <h2 id="preview-page" className="type-section text-peacock">
          Product page
        </h2>
        <Panel>
          <div className="grid gap-6 p-4 md:grid-cols-2">
            <div className="flex flex-wrap gap-3">
              {product.images.length ? product.images.map((i) => <Photo key={i.id} image={i} className="h-60 w-48" />) : <p className="type-label text-muted">No photos yet.</p>}
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="type-section text-peacock">{product.name}</h3>
              <p className="type-body">{tags}</p>
              {maker ? <p className="type-body">Woven by {maker}</p> : null}
              {priceText ? <p className="type-body font-semibold">{priceText}</p> : null}
              {product.description ? <p className="type-body">{product.description}</p> : null}
              <h4 className="type-body font-semibold text-peacock">Craft passport</h4>
              <dl className="type-label grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                {[["Maker", maker], ["Weave", product.weave], ["State of origin", product.state], ["Fabric", product.fabric], ...passport.map((f) => [FIELD_LABELS[f], product[f]])]
                  .filter(([, value]) => value)
                  .map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          </div>
        </Panel>
      </section>
    </div>
  );
}

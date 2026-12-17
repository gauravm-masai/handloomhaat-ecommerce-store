"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { saveProductAction, setPublishedAction } from "@/modules/catalog/staff/actions";
import type { EditorImage, EditorOptions, EditorProduct, Saved } from "@/modules/catalog/staff/editor";
import { FIELD_LABELS, missingPassport, PASSPORT_FIELDS, publishBlockers, TEXT_FIELDS, type ProductInput } from "@/modules/catalog/staff/editor-rules";
import { NO_OPTIONS, type Personalisation } from "@/modules/catalog/staff/personalisation-rules";
import { STATUS_LABELS } from "@/modules/catalog/staff/query";
import { rupeesToPaise } from "@/modules/catalog/staff/variant-rules";
import { Dialog } from "../Dialog";
import { ProductPreview } from "./ProductPreview";
import { Alert, control, Note, Panel, Pill, textButton } from "../ui";
import { ProductImages } from "./ProductImages";
import { ProductPersonalisation } from "./ProductPersonalisation";
import { ProductVariants, type ImageForm, type VariantRowForm } from "./ProductVariants";

const PROBLEMS: Record<string, string> = {
  invalid: "Enter a product name, give every photo a description and keep each field within its limit.",
  missing: "This product no longer exists.",
  conflict: "Someone else changed this product after you opened it. Nothing was saved. Note your changes, then reload.",
  live: "A published product cannot lose these:",
  category: "That category no longer exists. Reload and choose again.",
  collection: "One of those collections no longer exists. Reload and choose again.",
  images: "The photos have changed. Reload and try again.",
  sku: "Use letters, numbers, - and _ in each SKU. Check:",
  price: "Enter a price above zero, in rupees with at most two decimals. Check:",
  duplicate: "These SKUs are already in use:",
  combo: "Two SKUs cannot have the same colour and size, including retired ones. Check:",
  optionless: "With more than one SKU, each needs a colour or a size. Check:",
  identity: "A saved SKU keeps its code, colour and size. Reload and try again.",
  "live-sku": "A published product needs at least one SKU on sale.",
  tryon: "For try-on, enter the product type and choose a try-on photo of at least 1024×1280 pixels.",
  grant: "Your role cannot make one of these changes to the category, collections, SKUs, prices or personalisation. No changes were saved.",
  "saree-only": "Blouse stitching is for sarees only. Set the product type to saree, or switch stitching off.",
  options: "With stitching on, add at least one choice to each of:",
  state: "The product's status has already changed. Reload to see it.",
  blocked: "It cannot be published yet. Still needed:",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

type Form = Omit<ProductInput, "variants" | "images" | "personalisation"> & { images: ImageForm[]; variants: VariantRowForm[]; personalisation: Personalisation };

// A saved row is named by its id; a new one gets a key of its own.
const variantRows = (list: Saved["variants"]): VariantRowForm[] => list.map((v) => ({ ...v, key: v.id, price: v.price ?? "" }));

function initialForm(p: EditorProduct | null): Form {
  return {
    name: p?.name ?? "",
    categoryId: p?.categoryId ?? null,
    ...(Object.fromEntries([...TEXT_FIELDS, ...PASSPORT_FIELDS, "description"].map((k) => [k, p?.[k as keyof EditorProduct] ?? ""])) as Record<
      (typeof TEXT_FIELDS)[number] | (typeof PASSPORT_FIELDS)[number] | "description",
      string
    >),
    collectionIds: p?.collectionIds ?? [],
    images: p?.images.map((i) => ({ id: i.id, altText: i.altText, variantKey: i.variantId })) ?? [],
    variants: variantRows(p?.variants ?? []),
    personalisation: p?.personalisation ?? { customColourAllowed: false, stitchingAllowed: false, stitching: NO_OPTIONS },
    coverId: p?.images.find((i) => i.isCover)?.id ?? null,
    tryOnAllowed: p?.tryOnAllowed ?? false,
    tryOnImageId: p?.images.find((i) => i.isTryOn)?.id ?? null,
  };
}

type Grants = { edit: boolean; file: boolean; price: boolean; personalise: boolean; publish: boolean };
type Props = { product: EditorProduct | null; options: EditorOptions; can: Grants; showPrices: boolean; backHref: string; tab?: string };

export function ProductEditor({ product, options, can, showPrices, backHref, tab }: Props) {
  const { edit: canEdit, file: canFile } = can;
  const router = useRouter();
  const [saved, setSaved] = useState(() => initialForm(product));
  const [form, setForm] = useState(saved);
  const [pictures, setPictures] = useState<EditorImage[]>(product?.images ?? []);
  const [version, setVersion] = useState(product?.version ?? 0);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(product?.status ?? "DRAFT");
  const [activeTab, setActiveTab] = useState(tab ?? "details");
  const [confirming, setConfirming] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const live = status === "PUBLISHED";
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  // Warn before changes are lost: closing the tab, or following any link on the page.
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Leave without saving your changes?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  const set = (change: Partial<Form>) => {
    setForm((f) => ({ ...f, ...change }));
    setNotice("");
  };
  const byId = new Map(pictures.map((p) => [p.id, p]));
  const images = form.images.map((i) => ({ ...byId.get(i.id)!, altText: i.altText }));

  // The product as the form has it now, saved or not, so a manager can check edits before they go live.
  const draftProduct = (): EditorProduct | null => {
    if (!product) return null;
    const fields = Object.fromEntries([...TEXT_FIELDS, ...PASSPORT_FIELDS, "description"].map((k) => [k, form[k as keyof Form] as string]));
    return {
      ...product,
      ...fields,
      name: form.name,
      images: images.map((i) => ({ ...i, isCover: i.id === form.coverId })),
      variants: form.variants.map((v) => ({ ...v, id: v.id ?? v.key })) as EditorProduct["variants"],
    };
  };
  const draftPrice = () => {
    if (!showPrices) return undefined;
    const prices = form.variants.filter((v) => v.active).map((v) => rupeesToPaise(v.price)).filter((p): p is bigint => p !== null && p > 0n);
    return prices.length ? Number(prices.reduce((a, b) => (a < b ? a : b))) : null;
  };

  const save = () =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      try {
        // Without sight of prices the SKU list is left alone.
        const result = await saveProductAction(product?.id ?? null, version, showPrices ? form : { ...form, variants: undefined });
        if (!result.ok) {
          const missing = "missing" in result && result.missing ? ` ${result.missing.join(", ")}.` : "";
          setProblem(PROBLEMS[result.problem] + missing);
          return;
        }
        // The server's SKU rows and photo links replace the typed ones, ids and all.
        const stored = { ...form, variants: variantRows(result.variants), images: form.images.map((i) => ({ ...i, variantKey: result.photos[i.id] ?? null })) };
        setForm(stored);
        setSaved(stored);
        if (!product) return router.replace(`/internal/catalog/products/${result.id}?created=1`);
        setVersion(result.version);
        setNotice("Saved.");
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  // What is stored now, so the list matches what the server will check.
  const blockers = publishBlockers({
    name: saved.name,
    categoryId: saved.categoryId,
    weave: saved.weave,
    state: saved.state,
    fabric: saved.fabric,
    weaverId: product?.weaver?.name ?? null,
    photos: saved.images.length,
    hasPricedSku: saved.variants.some((v) => v.active && (!showPrices || (rupeesToPaise(v.price) ?? 0n) > 0n)),
  });

  const publish = (next: boolean) =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      setConfirming(false);
      try {
        const result = await setPublishedAction(product!.id, version, next);
        if (!result.ok) {
          const missing = "missing" in result && result.missing ? ` ${result.missing.join(", ")}.` : "";
          setProblem(PROBLEMS[result.problem] + missing);
          return;
        }
        setStatus(result.status);
        setVersion(result.version);
        setNotice(next ? "Published. It is in the store now." : "Withdrawn. It is no longer in the store.");
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  const text = (key: keyof Form, multiline = false) => {
    const label = FIELD_LABELS[key];
    const list = (TEXT_FIELDS as readonly string[]).includes(key) ? `suggest-${key}` : undefined;
    const props = {
      value: form[key] as string,
      disabled: !canEdit,
      onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
    };
    return (
      <label className={`type-label flex flex-col gap-1 font-semibold ${multiline ? "md:col-span-2" : ""}`}>
        {label}
        {multiline ? (
          <textarea {...props} rows={3} maxLength={4000} className={`${control} py-2 font-normal`} />
        ) : (
          <input {...props} list={list} maxLength={120} required={key === "name"} className={`${control} font-normal`} />
        )}
        {list ? (
          <datalist id={list}>
            {options.suggestions[key as (typeof TEXT_FIELDS)[number]].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        ) : null}
      </label>
    );
  };

  const maker = product?.weaver ? (
    <div className="type-label rounded-control bg-sage p-4">
      <p className="text-muted">Linked weaver</p>
      <p className="font-semibold">{product.weaver.name}</p>
      <p>
        {product.weaver.location}, {product.weaver.state}
      </p>
      <p className="text-muted">Managed by the Artisan &amp; Weaver Manager</p>
    </div>
  ) : (
    <Note>No weaver is linked. Save the draft and ask the Artisan &amp; Weaver Manager to link one.</Note>
  );

  const details = (
    <div className="grid gap-4 md:grid-cols-2">
      {text("name")}
      <label className="type-label flex flex-col gap-1 font-semibold">
        Category
        <select value={form.categoryId ?? ""} disabled={!canFile} onChange={(e) => set({ categoryId: e.target.value || null })} className={`${control} font-normal`}>
          <option value="">No category yet</option>
          {options.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {text("productType")}
      {maker}
      {text("description", true)}
      <h2 className="type-section text-peacock md:col-span-2">Discovery tags</h2>
      {text("weave")}
      {text("fabric")}
      {text("state")}
      {text("region")}
      {text("craft")}
      {text("occasion")}
      <fieldset className="md:col-span-2">
        <legend className="type-section mb-2 text-peacock">Collections</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {options.collections.map((c) => (
            <label key={c.id} className="type-label flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                disabled={!canFile}
                checked={form.collectionIds.includes(c.id)}
                onChange={(e) => set({ collectionIds: e.target.checked ? [...form.collectionIds, c.id] : form.collectionIds.filter((id) => id !== c.id) })}
              />
              {c.name}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );

  const tryOnChoices = images.filter((i) => i.hasTryOnSize);
  const photos = (
    <div className="flex flex-col gap-6">
      <ProductImages
        productId={product?.id ?? null}
        version={version}
        images={images}
        coverId={form.coverId}
        canEdit={canEdit}
        onChange={(next) => set({ images: next.map((i) => ({ id: i.id, altText: i.altText, variantKey: form.images.find((f) => f.id === i.id)!.variantKey })) })}
        onCover={(coverId) => set({ coverId })}
        onUploaded={(image, next) => {
          // Already saved on the server, so it joins both sides without touching unsaved edits.
          const row = { id: image.id, altText: image.altText, variantKey: null };
          setPictures((list) => [...list, image]);
          setForm((f) => ({ ...f, images: [...f.images, row] }));
          setSaved((f) => ({ ...f, images: [...f.images, row] }));
          setVersion(next);
        }}
      />
      {product ? (
        <fieldset className="flex flex-col gap-3 rounded-control border border-parchment p-4">
          <legend className="type-label px-1 font-semibold">Virtual try-on</legend>
          <label className="type-label flex min-h-11 items-center gap-3">
            <input type="checkbox" disabled={!canEdit} checked={form.tryOnAllowed} onChange={(e) => set({ tryOnAllowed: e.target.checked })} />
            Offer try-on for this product
          </label>
          {form.tryOnAllowed ? (
            <label className="type-label flex flex-col gap-1 font-semibold">
              Try-on photo
              <select value={form.tryOnImageId ?? ""} disabled={!canEdit} onChange={(e) => set({ tryOnImageId: e.target.value || null })} className={`${control} max-w-md font-normal`}>
                <option value="">Choose a clear, large photo of the garment</option>
                {tryOnChoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.altText}
                  </option>
                ))}
              </select>
              <span className="font-normal text-muted">The product type, on the Details tab, tells the preview how to drape or fit it.</span>
            </label>
          ) : null}
        </fieldset>
      ) : null}
    </div>
  );

  const variants = (
    <ProductVariants
      variants={form.variants}
      images={form.images}
      pictures={pictures}
      canList={canEdit && can.file && showPrices && can.price}
      canPrice={canEdit && can.price}
      canPhoto={canEdit}
      showPrices={showPrices}
      onChange={(next, images) => set({ variants: next, images })}
    />
  );

  const personalisation = (
    <ProductPersonalisation
      value={form.personalisation}
      productType={form.productType}
      prices={showPrices ? form.variants.filter((v) => v.active).map((v) => ({ key: v.key, label: [v.sku, v.colour, v.size].filter(Boolean).join(" · "), price: v.price })) : []}
      policy={options.policy}
      suggestions={options.stitchingSuggestions}
      canEdit={can.personalise}
      onChange={(next) => set({ personalisation: next })}
    />
  );

  const missing = missingPassport(form);
  const passport = (
    <div className="grid gap-4 md:grid-cols-2">
      <p className="type-label md:col-span-2">
        {[product?.weaver?.name ?? "No weaver linked", form.weave || "No weave", form.state || "No state", form.fabric || "No fabric"].join(" · ")}
      </p>
      <div className="md:col-span-2">
        <Note>{missing.length ? `Not filled in yet: ${missing.join(", ")}. These do not block publishing.` : "All passport details are filled in."}</Note>
      </div>
      {PASSPORT_FIELDS.map((f) => (
        <div key={f} className="contents">
          {text(f, true)}
        </div>
      ))}
    </div>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className={textButton}>
          ‹ Back to Products
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {dirty ? <span className="type-label text-muted">Unsaved changes</span> : null}
          {product ? (
            dirty ? (
              <Button variant="secondary" onClick={() => setPreviewing(true)}>
                Preview changes
              </Button>
            ) : (
              <ButtonLink href={`/internal/catalog/products/${product.id}/preview`} variant="secondary">
                Preview
              </ButtonLink>
            )
          ) : null}
          {product && can.publish ? (
            live ? (
              <Button variant="secondary" disabled={pending || dirty} onClick={() => setConfirming(true)}>
                Withdraw
              </Button>
            ) : (
              <Button variant="secondary" disabled={pending || dirty || blockers.length > 0} onClick={() => publish(true)}>
                {status === "UNPUBLISHED" ? "Republish" : "Publish"}
              </Button>
            )
          ) : null}
          {canEdit ? (
            <Button type="submit" variant="accent" disabled={!form.name.trim() || (Boolean(product) && !dirty)} pending={pending} pendingLabel="Saving…">
              {product ? "Save changes" : "Save draft"}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-page-title text-peacock">{product ? form.name || product.name : "Add product"}</h1>
          {product ? <p className="type-label text-muted">{product.code}</p> : null}
        </div>
        {product ? <Pill tone={live ? "plain" : "off"}>{STATUS_LABELS[status]}</Pill> : null}
      </div>
      {live && canEdit ? <Note>This product is published. Saved changes show in the store at once.</Note> : null}
      {product && can.publish && dirty ? <p className="type-label text-muted">Save your changes before {live ? "withdrawing" : "publishing"}.</p> : null}
      {product && can.publish && !live && blockers.length ? (
        <div className="type-label rounded-control bg-sage p-4 text-peacock">
          <p className="font-semibold">Needed before publishing</p>
          <ul className="flex flex-wrap gap-x-4">
            {blockers.map((b) => (
              <li key={b.label}>
                <button type="button" className={textButton} onClick={() => setActiveTab(b.tab)}>
                  {b.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <p role="status" className={notice ? "type-label rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        <div className="p-4 sm:p-6">
          <Tabs
            label="Product"
            selected={activeTab}
            onSelect={setActiveTab}
            items={[
              { id: "details", label: "Details", panel: details },
              { id: "images", label: "Images", panel: photos },
              { id: "variants", label: showPrices ? "Variants & prices" : "Variants", panel: variants },
              { id: "personalisation", label: "Personalisation", panel: personalisation },
              { id: "passport", label: "Craft passport", panel: passport },
            ]}
          />
        </div>
      </Panel>
      {previewing && draftProduct() ? (
        <Dialog title="Preview of your changes" onClose={() => setPreviewing(false)}>
          <ProductPreview product={draftProduct()!} price={draftPrice()} canEdit={canEdit} draft />
        </Dialog>
      ) : null}
      {confirming ? (
        <Dialog title="Withdraw this product?" onClose={() => setConfirming(false)}>
          <p className="type-body">
            {form.name} leaves the store at once. Its page stops opening, and shoppers with it in their bag cannot buy it. Past orders are not changed. You can publish it again.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Keep it published
            </Button>
            <Button variant="accent" onClick={() => publish(false)}>
              Withdraw product
            </Button>
          </div>
        </Dialog>
      ) : null}
    </form>
  );
}

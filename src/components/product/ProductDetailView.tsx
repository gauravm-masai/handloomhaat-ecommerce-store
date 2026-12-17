"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/Button";
import { HeartButton } from "@/components/wishlist/HeartButton";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { addToBag as saveToBag } from "@/modules/cart/actions";
import { MAX_QUANTITY } from "@/modules/cart/config";
import { quoteProduct, type QuoteResult } from "@/modules/pricing/actions";
import { isIndianPin, quote as priceOf, type PricingPolicy } from "@/modules/pricing/quote";
import { dominantShade, isShade } from "@/modules/cart/shade";
import type { DetailImage, DetailVariant, StitchingOptions } from "@/modules/storefront/product";
import { colourOf, findVariant, initialChoice, quotedVariant, sizesOf } from "@/modules/storefront/variants";
import { Gallery } from "./Gallery";
import { SizeGuide } from "./SizeGuide";

type Ok = Extract<QuoteResult, { ok: true }>;

export type ConfiguratorProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  dimensions: string | null;
  variants: DetailVariant[];
  images: DetailImage[];
  stitching: StitchingOptions | null;
  customColours: string[] | null;
  tryOn: boolean;
  /** A men's garment: its size guide says Chest where the others say Bust. */
  men?: boolean;
};

const STITCH_FIELDS = [
  ["designs", "stitching.design"],
  ["necklines", "stitching.neckline"],
  ["sleeves", "stitching.sleeves"],
  ["linings", "stitching.lining"],
] as const;

const chip = (on: boolean) =>
  cn(
    "type-body inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-4 font-medium transition-colors",
    on ? "border-peacock bg-peacock text-ivory" : "border-field-border bg-transparent text-ink hover:bg-sage",
  );
const selectClass = "type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/**
 * The photographs and the purchase column. Every choice is a request to the
 * server for a price; the server decides the fees and the date. Answers that
 * arrive late are thrown away, so the screen never shows an old price.
 */
export function ProductDetailView({
  product,
  initialSku,
  wishlistItemId,
  initialQuote,
  policy,
  copy,
  top,
  bottom,
}: {
  product: ConfiguratorProduct;
  initialSku: string | null;
  /** Set when the shopper came from this entry of their wishlist: adding to the bag moves it. */
  wishlistItemId?: string;
  initialQuote: Ok;
  /** The live settings, so the fee beside a switch is the one the server will charge. */
  policy: PricingPolicy;
  /** The page's strings, as one flat object. A function cannot cross from server to browser, so the lookup is built here. */
  copy: Record<string, string>;
  top: ReactNode;
  bottom: ReactNode;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const { variants } = product;
  const start = initialChoice(variants, initialSku);
  const [colour, setColour] = useState(start.colour);
  const [size, setSize] = useState(start.size);
  const [stitching, setStitching] = useState(false);
  const [stitch, setStitch] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState(false);
  const [customColour, setCustomColour] = useState("");
  const [pin, setPin] = useState("");
  // The PIN code last checked. A date shown for it is hidden as soon as the box no longer says the same.
  const [checkedPin, setCheckedPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [rowHidden, setRowHidden] = useState(false);
  const [footerSeen, setFooterSeen] = useState(false);
  // The bar steps aside at the page's foot so it never covers the footer links.
  const buyBarShown = rowHidden && !footerSeen;
  const buyRow = useRef<HTMLDivElement>(null);
  const [quote, setQuote] = useState<Ok>(initialQuote);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [warning, setWarning] = useState("");
  const [notice, setNotice] = useState("");
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  const [guide, setGuide] = useState(false);
  const latest = useRef(0);
  const firstSize = useRef<HTMLButtonElement>(null);
  const customRef = useRef<HTMLSelectElement>(null);
  const [photoError, setPhotoError] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const colours = colourOf(variants);
  const sizes = sizesOf(variants, colour);
  const needsSize = variants.some((v) => v.size);
  const chosen = findVariant(variants, colour, size);
  const priced = quotedVariant(variants, colour, size);
  const prices = new Set(variants.filter((v) => v.colour === colour).map((v) => v.pricePaise));
  const showFrom = needsSize && !chosen && prices.size > 1;

  // The photographs of the chosen colour first, then the product's own.
  const colourIds = new Set(variants.filter((v) => v.colour === colour).map((v) => v.id));
  const mine = product.images.filter((i) => i.variantId && colourIds.has(i.variantId));
  const shared = product.images.filter((i) => i.variantId === null);
  const gallery = [...mine, ...shared].map((image) => ({ ...image, label: t(`gallery.role.${image.role}`) }));

  // The purchase bar appears only while the Add to bag row is out of sight and the footer is not.
  useEffect(() => {
    const row = buyRow.current;
    if (!row) return;
    const watcher = new IntersectionObserver(([entry]) => setRowHidden(!entry.isIntersecting));
    watcher.observe(row);
    const footer = document.querySelector("footer");
    const footerWatcher = new IntersectionObserver(([entry]) => setFooterSeen(entry.isIntersecting));
    if (footer) footerWatcher.observe(footer);
    return () => {
      watcher.disconnect();
      footerWatcher.disconnect();
    };
  }, []);

  /** Ask the server for the price of this exact configuration. Only the newest answer is kept. */
  async function ask(next: { sku: string; stitching: boolean; custom: boolean; pin: string }) {
    const mark = ++latest.current;
    setBusy(true);
    setFailed(false);
    const result = await quoteProduct({ slug: product.slug, sku: next.sku, stitching: next.stitching, customColour: next.custom, pin: next.pin });
    if (mark !== latest.current) return;
    setBusy(false);
    if (result.ok) setQuote(result);
    else setFailed(true);
  }

  const settings = () => ({ sku: priced.sku, stitching, custom, pin: checkedPin });

  function chooseColour(next: string) {
    if (next === colour) return;
    const keep = findVariant(variants, next, size) ? size : "";
    setColour(next);
    setSize(keep);
    setWarning("");
    void ask({ ...settings(), sku: quotedVariant(variants, next, keep).sku });
  }
  function chooseSize(next: string) {
    setSize(next);
    setWarning("");
    void ask({ ...settings(), sku: quotedVariant(variants, colour, next).sku });
  }
  function toggleStitching(on: boolean) {
    setStitching(on);
    if (on && product.stitching) {
      setStitch(Object.fromEntries(STITCH_FIELDS.map(([key]) => [key, product.stitching?.[key][0] ?? ""])));
    }
    void ask({ ...settings(), stitching: on });
  }
  function toggleCustom(on: boolean) {
    setCustom(on);
    if (!on) setCustomColour("");
    setWarning("");
    void ask({ ...settings(), custom: on });
  }
  function pickShade(shade: string) {
    setCustomColour(shade);
    // The picker shows the same shade, however it was chosen.
    if (picker.current && isShade(shade)) picker.current.value = shade;
    setPhotoError(false);
    setWarning("");
  }
  /** The photo is only read here, in the browser. It is never uploaded. */
  async function matchPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.drawImage(bitmap, 0, 0, 64, 64);
      bitmap.close();
      const shade = dominantShade(context.getImageData(0, 0, 64, 64).data);
      if (!shade) throw new Error("no colour");
      pickShade(shade);
    } catch {
      setPhotoError(true);
    }
  }
  function checkDelivery(event: FormEvent) {
    event.preventDefault();
    const valid = isIndianPin(pin);
    setPinError(!valid);
    if (valid) {
      setCheckedPin(pin);
      void ask({ ...settings(), pin });
    }
  }
  async function addToBag() {
    if (needsSize && !chosen) {
      setNotice("");
      setWarning(t("size.required"));
      firstSize.current?.focus();
      return;
    }
    if (custom && !customColour) {
      setNotice("");
      setWarning(t("custom.required"));
      customRef.current?.focus();
      return;
    }
    setWarning("");
    setNotice("");
    setAdded(false);
    setAdding(true);
    // The server prices the line and saves it for the signed-in shopper; only the choices are sent.
    const result = await saveToBag({
      slug: product.slug,
      sku: priced.sku,
      stitching: stitching ? stitch : null,
      customColour: custom ? customColour : null,
      quantity,
      wishlistItemId,
    });
    setAdding(false);
    if (result.ok) {
      setAdded(true);
      setNotice(t("add.done"));
    } else if (result.reason === "signin") {
      // A guest signs in and returns to this product with the same variant.
      router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}?variant=${priced.sku}`)}`);
    } else setWarning(t(result.reason === "limit" ? "add.max" : "add.error"));
  }

  // The try-on page starts from the same choices, also after signing in.
  const tryOnHref = `/try-on?${new URLSearchParams({
    product: product.slug,
    variant: priced.sku,
    ...(custom && customColour ? { colour: customColour } : {}),
    ...(stitching ? { stitching: "1", ...stitch } : {}),
  })}`;
  const q = quote.quote;
  const extras = q.stitchingPaise > 0 || q.customColourPaise > 0;
  const dateLine =
    quote.pin === "valid" && pin === checkedPin
      ? t("delivery.date", { date: quote.delivery.label })
      : t("delivery.estimate", { days: q.days });

  return (
    <div className="grid gap-8 lg:grid-cols-[53%_42%] lg:justify-between">
      <Gallery key={gallery.map((g) => g.url).join("|")} images={gallery} t={t} />
      <div className="flex min-w-0 flex-col gap-5">
        {top}
        <div>
          <p className="type-price text-ink" aria-live="polite" aria-busy={busy}>
            {showFrom ? `${t("from")} ` : ""}
            {formatInr(q.basePaise)}
          </p>
          {product.description ? <p className="type-body measure mt-3 text-ink">{product.description}</p> : null}
        </div>

        {colours.length > 1 ? (
          <div role="group" aria-labelledby="pdp-colour" className="flex flex-col gap-2">
            <p id="pdp-colour" className="type-body font-semibold">
              {t("colour")}: <span className="font-normal">{colour}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {colours.map((c) => (
                <button key={c} type="button" aria-pressed={c === colour} onClick={() => chooseColour(c)} className={chip(c === colour)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        ) : colours.length === 1 ? (
          <p className="type-body">
            <span className="font-semibold">{t("colour")}</span> {colours[0]}
          </p>
        ) : null}

        {needsSize ? (
          <div role="group" aria-labelledby="pdp-size" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <p id="pdp-size" className="type-body font-semibold">
                {t("size")}
              </p>
              {variants.some((v) => v.measurements) ? (
                <button type="button" onClick={() => setGuide(true)} className="type-body font-medium text-peacock underline underline-offset-4">
                  {t("size.guide")}
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s, i) => (
                <button key={s} ref={i === 0 ? firstSize : undefined} type="button" aria-pressed={s === size} onClick={() => chooseSize(s)} className={chip(s === size)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : product.dimensions ? (
          <p className="type-body">
            <span className="font-semibold">{t("dimensions")}</span> {product.dimensions}
          </p>
        ) : null}

        {product.stitching ? (
          <fieldset className="flex flex-col gap-3 rounded-panel border border-sage p-4">
            <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={stitching} onChange={(e) => toggleStitching(e.target.checked)} className="size-5 accent-peacock" />
              <span>{t("stitching.label")}</span>
              <span className="ml-auto">{t("stitching.fee", { fee: formatInr(priceOf(priced.pricePaise, { stitching: true, customColour: false }, policy).stitchingPaise) })}</span>
            </label>
            <p className="type-label text-muted">{t("stitching.note")}</p>
            {stitching ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {STITCH_FIELDS.map(([key, label]) =>
                  product.stitching && product.stitching[key].length > 0 ? (
                    <label key={key} className="type-label flex flex-col gap-1 font-medium">
                      {t(label)}
                      <select value={stitch[key] ?? ""} onChange={(e) => setStitch((s) => ({ ...s, [key]: e.target.value }))} className={selectClass}>
                        {product.stitching[key].map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null,
                )}
                <p className="type-label text-muted sm:col-span-2">{t("stitching.measure")}</p>
              </div>
            ) : null}
          </fieldset>
        ) : null}

        {product.customColours ? (
          <fieldset className="flex flex-col gap-3 rounded-panel border border-sage p-4">
            <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={custom} onChange={(e) => toggleCustom(e.target.checked)} className="size-5 accent-peacock" />
              <span>{t("custom.label")}</span>
              <span className="ml-auto">{t("custom.fee", { fee: formatInr(priceOf(priced.pricePaise, { stitching: false, customColour: true }, policy).customColourPaise) })}</span>
            </label>
            <p className="type-label text-muted">{t("custom.note", { percent: policy.customColourBps / 100, days: policy.customColourDays })}</p>
            {custom ? (
              <div className="flex flex-col gap-3">
                <label className="type-label flex flex-col gap-1 font-medium">
                  {t("custom.choose")}
                  <select ref={customRef} value={isShade(customColour) ? "" : customColour} onChange={(e) => pickShade(e.target.value)} className={selectClass}>
                    <option value="">{t("custom.none")}</option>
                    {product.customColours.filter((c) => c !== colour).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="type-label flex min-h-11 items-center gap-3 font-medium">
                  <input ref={picker} type="color" onChange={(e) => pickShade(e.target.value.toLowerCase())} className="h-11 w-16 cursor-pointer" />
                  {t("custom.picker")}
                </label>
                <label className="type-label flex flex-col gap-1 font-medium">
                  {t("custom.photo")}
                  <input type="file" accept="image/*" onChange={(e) => void matchPhoto(e.target.files?.[0])} className="min-h-11" />
                  <span className="font-normal text-muted">{t("custom.photoHelp")}</span>
                </label>
                <p role="alert" className="type-label text-error empty:hidden">{photoError ? t("custom.photoError") : ""}</p>
                <p role="status" className="type-label flex items-center gap-2 empty:hidden">
                  {isShade(customColour) ? (
                    <>
                      <span aria-hidden="true" className="size-6 rounded-control border border-taupe" style={{ backgroundColor: customColour }} />
                      {t("custom.selected", { shade: customColour })}
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
          </fieldset>
        ) : null}

        {extras ? (
          <dl aria-label={t("quote.label")} className="type-body flex flex-col gap-1 rounded-panel bg-sage p-4">
            <Line label={t("quote.base")} value={formatInr(q.basePaise)} />
            {q.stitchingPaise > 0 ? <Line label={t("quote.stitching")} value={formatInr(q.stitchingPaise)} /> : null}
            {q.customColourPaise > 0 ? <Line label={t("quote.custom")} value={formatInr(q.customColourPaise)} /> : null}
            <Line label={t("quote.total")} value={formatInr(q.totalPaise)} strong />
          </dl>
        ) : null}
        <p className="type-label text-muted">{t("quote.tax")}</p>

        <div role="alert" className="type-body font-medium text-error empty:hidden">
          {warning || (failed ? t("quote.error") : "")}
        </div>
        <div role="status" className="type-body flex flex-wrap items-center justify-between gap-2 rounded-panel bg-sage p-3 empty:hidden">
          {notice ? <span>{notice}</span> : null}
          {added ? (
            <Link href="/cart" className="font-semibold text-peacock underline underline-offset-4">
              {t("add.view")}
            </Link>
          ) : null}
        </div>

        {product.stitching || product.customColours ? (
          <ButtonLink variant="secondary" href={`/products/${product.slug}/customise?variant=${encodeURIComponent(priced.sku)}`} className="w-full">
            {t("studio")}
          </ButtonLink>
        ) : null}
        <div ref={buyRow} className="flex items-stretch gap-3">
          <Stepper value={quantity} onChange={setQuantity} t={t} />
          <Button onClick={addToBag} disabled={busy} pending={adding} className="flex-1">
            {t("add")} · {formatInr(q.totalPaise * quantity)}
          </Button>
        </div>
        <HeartButton product={{ id: product.id, name: product.name }} returnTo={`/products/${product.slug}?variant=${priced.sku}`} variant="button" />
        {product.tryOn ? (
          <ButtonLink variant="secondary" href={tryOnHref} className="w-full">
            {t("tryOn")}
          </ButtonLink>
        ) : null}
        <ButtonLink variant="secondary" href={`/stylist?with=${encodeURIComponent(product.slug)}`} className="w-full">
          {t("stylist")}
        </ButtonLink>

        <form onSubmit={checkDelivery} noValidate className="flex flex-col gap-2">
          <label htmlFor="pdp-pin" className="type-label font-medium">
            {t("delivery.label")}
          </label>
          <div className="flex gap-2">
            <input
              id="pdp-pin"
              value={pin}
              onChange={(e) => (setPin(e.target.value.replace(/\D/g, "").slice(0, 6)), setPinError(false))}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder={t("delivery.placeholder")}
              aria-invalid={pinError || undefined}
              aria-describedby="pdp-delivery"
              className={cn(selectClass, "flex-1", pinError && "border-2 border-error")}
            />
            <Button type="submit" variant="secondary">
              {t("delivery.check")}
            </Button>
          </div>
          <p id="pdp-delivery" aria-live="polite" className={cn("type-label", pinError ? "font-medium text-error" : "text-muted")}>
            {pinError ? t("delivery.invalid") : dateLine}
            {!pinError && extras ? ` ${t("delivery.made")}` : ""}
          </p>
        </form>

        {bottom}
      </div>
      {buyBarShown ? (
        <div role="region" aria-label={t("sticky.label")} className="fixed inset-x-0 bottom-0 z-40 border-t border-gold bg-ivory shadow-lg">
          <div className="mx-auto flex max-w-[90rem] items-center gap-4 px-6 py-3">
            <p className="type-body mr-auto min-w-0 truncate font-semibold text-peacock">{product.name}</p>
            <Stepper value={quantity} onChange={setQuantity} t={t} id="bar" />
            <Button onClick={addToBag} disabled={busy} pending={adding}>
              {t("add")} · {formatInr(q.totalPaise * quantity)}
            </Button>
          </div>
        </div>
      ) : null}
      {guide ? <SizeGuide variants={variants.filter((v) => v.colour === colour)} men={product.men} t={t} onClose={() => setGuide(false)} /> : null}
    </div>
  );
}

/** Whole units from 1 up to the most one line may hold. Typing is not needed; the two buttons and the number are enough. */
function Stepper({ value, onChange, t, id }: { value: number; onChange: (n: number) => void; t: (key: string) => string; id?: string }) {
  const step = "flex size-11 items-center justify-center text-xl text-peacock hover:bg-sage disabled:cursor-not-allowed disabled:opacity-60";
  return (
    <div role="group" aria-label={t("quantity")} className="inline-flex min-h-11 items-center rounded-control border border-peacock">
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label={t("quantity.less")} className={step}>
        <span aria-hidden="true">−</span>
      </button>
      <output id={id ? `qty-${id}` : undefined} aria-live="polite" className="type-body min-w-8 text-center font-semibold">
        {value}
      </output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= MAX_QUANTITY} aria-label={t("quantity.more")} className={step}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "mt-1 border-t border-gold pt-2 font-semibold")}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

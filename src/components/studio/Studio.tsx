"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { saveStudio } from "@/modules/cart/actions";
import { checkMeasurements, MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { quoteProduct, type QuoteResult } from "@/modules/pricing/actions";
import { quote as priceOf } from "@/modules/pricing/quote";
import { sizesOf } from "@/modules/storefront/variants";
import { AiColour, type AiPicture } from "./AiColour";
import { ColourWords, type Allowance } from "./ColourWords";
import { ColourStep } from "./ColourStep";
import { Preview } from "./Preview";
import { ReviewStep } from "./ReviewStep";
import { StitchStep } from "./StitchStep";
import { linkButton } from "./styles";
import type { Draft, StudioProps } from "./types";

type Step = "colour" | "stitching" | "review";
type Ok = Extract<QuoteResult, { ok: true }>;

/**
 * The customisation studio: a sticky photograph beside a three-step panel (colour,
 * stitching, review). Only the steps the product offers appear. The total and the
 * delivery date always come from the server; a late answer is thrown away. Nothing
 * is saved until the shopper confirms on the last step, and leaving changes nothing.
 */
export function Studio({ product, draft: initial, lineId, profiles, policy, copy, measureCopy, ai, initialQuote }: StudioProps & { initialQuote: Ok }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const tm = useMemo(() => makeTranslate(measureCopy), [measureCopy]);
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(initial);
  const hasColour = product.customColours !== null;
  const hasStitching = product.stitching !== null;
  const steps: Step[] = [...(hasColour ? (["colour"] as const) : []), ...(hasStitching ? (["stitching"] as const) : []), "review"];
  const [step, setStep] = useState<Step>(steps[0]);
  const [quote, setQuote] = useState<Ok>(initialQuote);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  /** The saved AI choice and the day's messages, shared by the colour words and the picture. */
  const [aiAllowed, setAiAllowed] = useState(ai.consent);
  const [allowance, setAllowance] = useState<Allowance>({ left: ai.left, limit: ai.limit });
  const [aiPicture, setAiPicture] = useState<AiPicture | null>(null);
  const [saving, setSaving] = useState(false);
  const latest = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLDivElement>(null);

  const variant = product.variants.find((v) => v.sku === draft.sku) ?? product.variants[0];
  const sizes = sizesOf(product.variants, variant.colour).length > 0
    ? product.variants.filter((v) => v.colour === variant.colour && v.size).map((v) => ({ sku: v.sku, size: v.size }))
    : [];
  const hasShade = draft.shade !== "";
  // The try-on page starts from the same colour and size. It draws the saree and colour only.
  const tryOnHref = `/try-on?${new URLSearchParams({
    product: product.slug,
    variant: draft.sku,
    ...(hasShade ? { colour: draft.shade } : {}),
    ...(draft.stitchOn ? { stitching: "1", ...draft.stitch } : {}),
  })}`;
  // An AI picture belongs to one colour on one size; any other choice drops it.
  const aiImage = aiPicture && aiPicture.shade === draft.shade && aiPicture.sku === draft.sku ? aiPicture.image : null;
  const photo = product.photos.find((p) => p.variantId === variant.id) ?? product.photos.find((p) => p.variantId === null) ?? product.photos[0];

  // Ask the server for the price of this exact configuration. Only the newest answer is kept.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const mark = ++latest.current;
    setBusy(true);
    setFailed(false);
    void quoteProduct({ slug: product.slug, sku: draft.sku, stitching: draft.stitchOn, customColour: hasShade }).then((result) => {
      if (mark !== latest.current) return;
      setBusy(false);
      if (result.ok) setQuote(result);
      else setFailed(true);
    });
  }, [product.slug, draft.sku, draft.stitchOn, hasShade]);

  const change = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setProblem("");
  };

  /** The measurement problems of the current choices; empty when stitching is off or all is valid. */
  function measurementErrors(): Record<string, string> {
    if (!draft.stitchOn) return {};
    const saved = profiles.find((p) => p.id === draft.profileId);
    const values = saved ? Object.fromEntries(Object.entries(saved.measurements).map(([k, q]) => [k, String(q / 4)])) : draft.values;
    const result = checkMeasurements(values, draft.stitch.sleeves?.trim().toLowerCase() === "sleeveless");
    return result.ok ? {} : result.errors;
  }

  function go(next: Step) {
    if (next === "review" && step === "stitching") {
      const found = measurementErrors();
      setErrors(found);
      if (Object.keys(found).length > 0) {
        setProblem(t("error.measurements", { n: Object.keys(found).length }));
        return;
      }
    }
    setErrors({});
    setProblem("");
    setStep(next);
    heading.current?.focus();
  }

  const index = steps.indexOf(step);
  const q = quote.quote;
  const stitchFee = formatInr(priceOf(q.basePaise, { stitching: true, customColour: false }, policy).stitchingPaise);
  const colourFee = formatInr(priceOf(q.basePaise, { stitching: false, customColour: true }, policy).customColourPaise);

  async function confirm() {
    const found = measurementErrors();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setStep("stitching");
      setProblem(t("error.measurements", { n: Object.keys(found).length }));
      return;
    }
    setSaving(true);
    setProblem("");
    const result = await saveStudio({
      lineId: lineId ?? undefined,
      slug: product.slug,
      sku: draft.sku,
      stitching: draft.stitchOn ? draft.stitch : null,
      customColour: hasShade ? draft.shade : null,
      measurements: draft.stitchOn && !draft.profileId ? draft.values : null,
      profileId: draft.stitchOn ? draft.profileId : null,
      saveAs: draft.stitchOn && !draft.profileId && draft.saveAs.trim() ? draft.saveAs.trim() : null,
      note: draft.stitchOn && draft.note.trim() ? draft.note.trim() : null,
    });
    setSaving(false);
    if (result.ok) return router.push("/cart");
    if (result.reason === "signin") return router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}/customise?variant=${draft.sku}`)}`);
    if (result.reason === "measurements") {
      setErrors(result.errors ?? {});
      setStep("stitching");
    }
    // A choice that is no longer offered needs a fresh look: the page is reloaded with current options.
    setProblem(t(`error.${result.reason}`));
    if (result.reason === "invalid" || result.reason === "unavailable" || result.reason === "not_found") router.refresh();
  }

  const backHref = lineId ? "/cart" : `/products/${product.slug}?variant=${encodeURIComponent(draft.sku)}`;
  const next = steps[index + 1];

  return (
    <div className="grid gap-8 lg:grid-cols-[45%_49%] lg:items-start lg:justify-between">
      <Preview
        key={photo?.url}
        src={photo?.url ?? ""}
        alt={photo?.alt || product.name}
        shade={draft.shade}
        ai={aiImage}
        original={variant.colour}
        t={t}
      />

      <div className="flex min-w-0 flex-col gap-5">
        <div>
          <p className="type-label font-bold uppercase tracking-widest text-madder">{t("eyebrow")}</p>
          <h1 ref={heading} tabIndex={-1} className="type-page-title mt-1 text-peacock outline-none">
            {product.name}
          </h1>
          <p className="type-body mt-1 flex flex-wrap justify-between gap-2">
            <span>{[product.facts, variant.colour, variant.size].filter(Boolean).join(" · ")}</span>
            <span className="type-price">{formatInr(q.basePaise)}</span>
          </p>
        </div>

        <ol aria-label={t("steps.label")} className="flex flex-wrap border-b border-sage">
          {steps.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                aria-current={s === step ? "step" : undefined}
                onClick={() => go(s)}
                className={cn("type-body min-h-11 border-b-4 px-4 py-2", s === step ? "border-peacock font-semibold" : "border-transparent hover:bg-sage")}
              >
                {String(i + 1).padStart(2, "0")} {t(`steps.${s}`)}
              </button>
            </li>
          ))}
        </ol>

        {step === "colour" && product.customColours ? (
          <ColourStep
            current={variant.colour}
            shade={draft.shade}
            palette={product.customColours.filter((c) => c !== variant.colour)}
            fee={colourFee}
            percent={policy.customColourBps / 100}
            days={policy.customColourDays}
            t={t}
            onShade={(shade) => change({ shade })}
            words={<ColourWords allowed={aiAllowed} onAllowed={setAiAllowed} allowance={allowance} onAllowance={setAllowance} available={ai.available} t={t} onShade={(shade) => change({ shade })} />}
          >
            {draft.shade ? (
              <AiColour key={`${draft.sku}|${draft.shade}`} slug={product.slug} sku={draft.sku} shade={draft.shade} allowed={aiAllowed} available={ai.available} allowance={allowance} onAllowance={setAllowance} t={t} onPicture={setAiPicture} />
            ) : null}
          </ColourStep>
        ) : null}
        {step === "stitching" && product.stitching ? (
          <StitchStep offered={product.stitching} draft={draft} profiles={profiles} errors={errors} fee={stitchFee} days={policy.stitchingDays} t={t} tm={tm} onChange={change} />
        ) : null}
        {step === "review" ? (
          <ReviewStep
            draft={draft}
            colour={variant.colour}
            sizes={sizes}
            profiles={profiles}
            hasColour={hasColour}
            hasStitching={hasStitching}
            t={t}
            tm={tm}
            onSize={(sku) => change({ sku })}
            onEdit={go}
          />
        ) : null}

        <div role="alert" className="type-body font-medium text-error empty:hidden">
          {problem || (failed ? t("error.quote") : "")}
          {problem && Object.keys(errors).length > 0 ? (
            <ul className="mt-1 list-disc pl-5 font-normal">
              {MEASUREMENT_FIELDS.filter((f) => errors[f.key]).map((f) => (
                <li key={f.key}>
                  <a href={`#studio-m-${f.key}`} className="underline">
                    {tm(`m.${f.key}`)}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div ref={summary} aria-live="polite" aria-busy={busy} aria-label={t("summary.label")} className="rounded-panel border-t-2 border-gold bg-parchment p-5">
          <dl className="type-body flex flex-col gap-1">
            <Row label={t("summary.base")} value={formatInr(q.basePaise)} />
            {q.customColourPaise > 0 ? <Row label={t("summary.colour")} value={formatInr(q.customColourPaise)} /> : null}
            {q.stitchingPaise > 0 ? <Row label={t("summary.stitching")} value={formatInr(q.stitchingPaise)} /> : null}
            <Row label={t("summary.total")} value={formatInr(q.totalPaise)} strong />
          </dl>
          <p className="type-label mt-3 text-muted">{t("summary.delivery", { date: quote.delivery.label, days: q.days })}</p>
          <p className="type-label text-muted">{t("summary.tax")}</p>
          {product.tryOn ? (
            <div className="mt-3 flex flex-col gap-1">
              <Link href={tryOnHref} className={linkButton}>
                {t("tryon.link")}
              </Link>
              <p className="type-label text-muted">{t("tryon.note")}</p>
            </div>
          ) : null}
          {step === "review" ? (
            <Button onClick={() => void confirm()} pending={saving} disabled={busy || failed} className="mt-4 w-full">
              {lineId ? t("confirm.update") : t("confirm.add")} · {formatInr(q.totalPaise)}
            </Button>
          ) : (
            <Button onClick={() => next && go(next)} disabled={busy} className="mt-4 w-full">
              {t("next", { step: next ? t(`steps.${next}`) : "" })} →
            </Button>
          )}
        </div>

        <Link href={backHref} className={linkButton}>
          {t(lineId ? "close.bag" : "close.product")}
        </Link>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "mt-1 border-t border-gold pt-2 font-semibold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

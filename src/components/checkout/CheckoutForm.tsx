"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { payForOrder, previewOffers, startCheckout } from "@/modules/checkout/actions";
import { MEASUREMENT_FIELDS, NO_BENEFITS, PAYMENT_METHODS, validateCheckout, type AddressData, type BenefitSelection, type BenefitView, type Method } from "@/modules/checkout/contracts";
import { EMPTY_MOCK, methodDetail, validateMock, type MockFields } from "@/modules/checkout/mock-payment";
import { AddressFields, EMPTY_ADDRESS, type AddressDraft } from "./AddressFields";
import { BenefitsPanel } from "./BenefitsPanel";
import { CheckoutProgress, type ProgressLabels } from "./CheckoutProgress";
import { MockPayment } from "./MockPayment";

export type SummaryLine = {
  id: string;
  name: string;
  imageUrl: string | null;
  imageSrcSet?: string;
  colour: string;
  size: string;
  stitching: string;
  customColour: string | null;
  quantity: number;
  totalPaise: number;
  sleeveless: boolean;
  /** True when this line is stitched and so needs measurements. */
  needsMeasurements: boolean;
};

export type CheckoutSummary = { lines: SummaryLine[]; benefits: BenefitView; deliveryLabel: string };

type Saved = AddressData & { id: string };
const NEW = "new";
type Step = "delivery" | "payment";
/** What to bring into view after the screen changes: the first wrong field, the message at the top, or the new step's title. */
type Reveal = "field" | "banner" | "step";

const addressText = (a: AddressData) => `${a.recipientName}, ${a.line1}${a.line2 ? `, ${a.line2}` : ""}, ${a.city}, ${a.state} ${a.pincode} · ${a.phone}`;

/**
 * The checkout, in two steps: delivery details, then review and payment. It
 * gathers choices and shows what the server priced; it never works out a price.
 * "Pay" first asks the server to freeze the reviewed quote (an attempt), then
 * asks it to take the simulated payment for that attempt. The pretend payment
 * screens keep what is typed in this tab only.
 */
export function CheckoutForm({
  summary,
  saved,
  copy,
  bagHref,
  progress,
}: {
  summary: CheckoutSummary;
  saved: Saved[];
  copy: Record<string, string>;
  bagHref: string;
  progress: ProgressLabels;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<Step>("delivery");
  const [addressId, setAddressId] = useState<string>(saved[0]?.id ?? NEW);
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [saveAddress, setSaveAddress] = useState(true);
  const [billingOn, setBillingOn] = useState(false);
  const [billing, setBilling] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [measure, setMeasure] = useState<Record<string, Record<string, string>>>({});
  const [wrap, setWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [hidePrices, setHidePrices] = useState(false);
  const [method, setMethod] = useState<Method>("UPI");
  const [mock, setMock] = useState<MockFields>(EMPTY_MOCK);
  const [mockErrors, setMockErrors] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<"SUCCESS" | "FAILURE">("SUCCESS");
  // What the shopper asked for and what the server said it is worth. Every amount on screen comes from `view`.
  const [selection, setSelection] = useState<BenefitSelection>(NO_BENEFITS);
  const [view, setView] = useState<BenefitView>(summary.benefits);
  const [rejection, setRejection] = useState<{ code?: string; points?: string; gift?: string }>({});
  const [benefitBusy, setBenefitBusy] = useState(false);
  // Only the newest answer is used, so a slow reply to an earlier click cannot overwrite a later one.
  const asked = useRef(0);
  const free = view.payablePaise === 0;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState("");
  const [working, setWorking] = useState(false);
  const [reveal, setReveal] = useState<{ kind: Reveal; n: number }>({ kind: "banner", n: 0 });
  // The reviewed attempt. Any change to the form drops it, so the price paid is always the price reviewed.
  const attempt = useRef<string | null>(null);
  // One reference per payment try. A resend of the same click reuses it; a new try after a failure takes a new one.
  const reference = useRef<string>(crypto.randomUUID());

  /** Bring something into view and put keyboard focus on it, once the new screen has been drawn. */
  const show = (kind: Reveal) => setReveal((r) => ({ kind, n: r.n + 1 }));
  useEffect(() => {
    if (reveal.n === 0) return;
    const root = form.current;
    let target: HTMLElement | null = null;
    if (reveal.kind === "field") target = root?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? null;
    else if (reveal.kind === "step") target = root?.querySelector<HTMLElement>("#co-step-title") ?? null;
    // A problem with no field of its own (no address chosen) or a message from the server: the message at the top.
    target ??= bannerRef.current;
    if (!target) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: reveal.kind === "step" ? "start" : "center", behavior: calm ? "auto" : "smooth" });
    target.focus({ preventScroll: true });
  }, [reveal]);

  function touch<T>(setter: (value: T) => void) {
    return (value: T) => {
      attempt.current = null;
      setter(value);
    };
  }

  /** Forget the errors of fields the shopper has just changed. The summary message goes too, once nothing is left wrong. */
  function dropErrors(keys: string[]) {
    const left = { ...errors };
    let changed = false;
    for (const key of keys) {
      if (key in left) {
        delete left[key];
        changed = true;
      }
    }
    if (!changed) return;
    setErrors(left);
    if (Object.keys(left).length === 0 && Object.keys(mockErrors).length === 0 && banner === t("err.summary")) setBanner("");
  }

  const changedKeys = <T extends Record<string, string>>(before: T, after: T) => (Object.keys(after) as (keyof T & string)[]).filter((k) => after[k] !== before[k]);

  function changeAddress(prefix: "address" | "billing") {
    return (next: AddressDraft) => {
      const before = prefix === "address" ? address : billing;
      attempt.current = null;
      (prefix === "address" ? setAddress : setBilling)(next);
      dropErrors([...changedKeys(before, next).map((k) => `${prefix}.${k}`), ...(prefix === "address" ? ["address"] : [])]);
    };
  }

  function changeMock(next: MockFields) {
    const gone = changedKeys(mock, next).filter((k) => k in mockErrors);
    setMock(next);
    if (gone.length === 0) return;
    const left = { ...mockErrors };
    for (const k of gone) delete left[k];
    setMockErrors(left);
    if (Object.keys(left).length === 0 && Object.keys(errors).length === 0 && banner === t("err.summary")) setBanner("");
  }

  /** The server refused or could not use the code, points or coupon: the earlier refusal no longer applies once the shopper edits the box. */
  function editBenefit(field: "code" | "points") {
    setRejection((r) => (r[field] === undefined ? r : { ...r, [field]: undefined }));
  }

  const stitched = summary.lines.filter((l) => l.needsMeasurements);

  async function changeBenefits(next: BenefitSelection) {
    attempt.current = null;
    const mine = ++asked.current;
    setBenefitBusy(true);
    setRejection({});
    setBanner("");
    try {
      let answer = await previewOffers(next);
      if (mine !== asked.current) return;
      if (!answer.ok) {
        if (answer.reason === "signin") router.push("/login?next=/checkout");
        else setBanner(t("benefit.error"));
        return;
      }
      let kept = next;
      if (answer.view.code.state === "REJECTED") {
        // A code that cannot be used is not kept: show why, and price the bag again as it was.
        setRejection({ code: answer.view.code.reason });
        kept = { ...next, code: selection.code };
        answer = await previewOffers(kept);
        if (mine !== asked.current) return;
        if (!answer.ok) return;
      }
      // Keep only what the server accepted: a code removed above, points the bag can no longer take, a coupon with nothing to pay.
      setSelection({ code: kept.code, points: answer.view.pointsUsed, gift: kept.gift && answer.view.couponPaise > 0 });
      setView(answer.view);
    } catch {
      setBanner(t("benefit.error"));
    } finally {
      if (mine === asked.current) setBenefitBusy(false);
    }
  }

  function raw() {
    const clean = (d: AddressDraft) => ({ ...d });
    return {
      addressId: addressId === NEW ? null : addressId,
      address: addressId === NEW ? clean(address) : null,
      saveAddress,
      billing: billingOn ? clean(billing) : null,
      gift: { wrap, message: giftMessage, hidePrices },
      measurements: measure,
      benefits: selection,
    };
  }

  function showErrors(next: Record<string, string>) {
    setErrors(next);
    setBanner(t("err.summary"));
    show("field");
  }

  /** Step one to step two: the delivery details are checked here, then the review and payment are shown. */
  function toPayment() {
    const checked = validateCheckout(raw(), stitched.map((l) => ({ id: l.id, sleeveless: l.sleeveless })));
    if (!checked.ok) return showErrors(checked.errors);
    setErrors({});
    setBanner("");
    setStep("payment");
    show("step");
  }

  function toDelivery() {
    setBanner("");
    setStep("delivery");
    show("step");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (working) return;
    setBanner("");
    if (step === "delivery") return toPayment();

    const checked = validateCheckout(raw(), stitched.map((l) => ({ id: l.id, sleeveless: l.sleeveless })));
    if (!checked.ok) {
      setStep("delivery");
      return showErrors(checked.errors);
    }
    if (!free) {
      const wrong = validateMock(method, mock);
      setMockErrors(wrong);
      if (Object.keys(wrong).length > 0) {
        setBanner(t("err.summary"));
        return show("field");
      }
    }
    setErrors({});
    setWorking(true);
    try {
      if (!attempt.current) {
        const review = await startCheckout(raw());
        if (!review.ok) {
          if (review.reason === "invalid") {
            setStep("delivery");
            showErrors(review.errors);
          } else if (review.reason === "benefits") {
            setStep("delivery");
            setRejection({ code: review.errors.code, points: review.errors.points, gift: review.errors.gift });
            setBanner(t("benefit.review"));
            show("banner");
          } else if (review.reason === "signin") router.push("/login?next=/checkout");
          else {
            setBanner(t(review.reason === "empty" ? "pay.review" : "pay.unavailable"));
            show("banner");
          }
          if (review.reason === "empty" || review.reason === "unavailable") router.refresh();
          return;
        }
        attempt.current = review.attemptId;
      }
      const result = await payForOrder({ attemptId: attempt.current, reference: reference.current, method, outcome });
      if (result.kind === "confirmed") {
        router.push(`/checkout/confirmation/${result.orderId}?placed=1`);
        return;
      }
      if (result.kind === "failed") {
        // The failure is on record; the next try is a new payment with its own reference.
        reference.current = crypto.randomUUID();
        setBanner(t("pay.failed"));
        show("banner");
      } else if (result.kind === "review") {
        attempt.current = null;
        setBanner(t(result.reason === "UNAVAILABLE" ? "pay.unavailable" : "pay.review"));
        show("banner");
        router.refresh();
      } else if (result.kind === "signin") router.push("/login?next=/checkout");
      else {
        attempt.current = null;
        setBanner(t("pay.error"));
        show("banner");
      }
    } catch {
      // A lost connection: the reference is kept, so sending again cannot pay twice.
      setBanner(t("pay.error"));
      show("banner");
    } finally {
      setWorking(false);
    }
  }

  const section = "min-w-0 rounded-panel border border-sage p-5";
  const legend = "type-section text-peacock";
  const radio = "flex min-h-11 cursor-pointer items-center gap-3 type-body";
  const onPayment = step === "payment";
  const deliveryTo = addressId === NEW ? address : (saved.find((a) => a.id === addressId) ?? null);
  const detail = methodDetail(method, mock);

  return (
    <div>
      <CheckoutProgress labels={progress} current={onPayment ? 2 : 1} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_24rem] lg:items-start">
        <form ref={form} onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-6">
          <div ref={bannerRef} tabIndex={-1} role="alert" className="type-body scroll-mt-28 rounded-panel border-2 border-error p-3 font-medium text-error outline-none empty:hidden">
            {banner}
          </div>
          <h2 id="co-step-title" tabIndex={-1} className="type-section scroll-mt-28 text-peacock outline-none">
            {onPayment ? t("review.heading") : t("progress.delivery")}
          </h2>

          {/* Step one stays on the page, only hidden, so what was typed is kept when the shopper goes back. */}
          <div className={onPayment ? "hidden" : "contents"}>
            <fieldset className={section}>
              <legend className={legend}>{t("address.heading")}</legend>
              <div className="mt-4 flex flex-col gap-4">
                {saved.length > 0 ? (
                  <div role="radiogroup" aria-label={t("address.saved")} className="flex flex-col gap-2">
                    {saved.map((a) => (
                      <label key={a.id} className={cn(radio, "items-start rounded-control border p-3", addressId === a.id ? "border-peacock bg-sage" : "border-field-border")}>
                        <input
                          type="radio"
                          name="address"
                          checked={addressId === a.id}
                          onChange={() => {
                            touch(setAddressId)(a.id);
                            dropErrors(["address"]);
                          }}
                          className="mt-1 size-5 accent-peacock"
                        />
                        <span>
                          <span className="font-semibold">{a.recipientName}</span>, {a.line1}
                          {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                        </span>
                      </label>
                    ))}
                    <label className={cn(radio, "rounded-control border p-3", addressId === NEW ? "border-peacock bg-sage" : "border-field-border")}>
                      <input type="radio" name="address" checked={addressId === NEW} onChange={() => touch(setAddressId)(NEW)} className="size-5 accent-peacock" />
                      {t("address.new")}
                    </label>
                  </div>
                ) : null}
                {addressId === NEW ? (
                  <>
                    <AddressFields prefix="address" value={address} onChange={changeAddress("address")} errors={errors} t={t} />
                    <label className={radio}>
                      <input type="checkbox" checked={saveAddress} onChange={(e) => touch(setSaveAddress)(e.target.checked)} className="size-5 accent-peacock" />
                      {t("f.save")}
                    </label>
                  </>
                ) : null}
                {errors.address ? <p className="type-label font-medium text-error">{t(`err.${errors.address}`)}</p> : null}

                <label className={radio}>
                  <input type="checkbox" checked={billingOn} onChange={(e) => touch(setBillingOn)(e.target.checked)} className="size-5 accent-peacock" />
                  {t("billing.different")}
                </label>
                {billingOn ? (
                  <div className="flex flex-col gap-3">
                    <h3 className="type-body font-semibold">{t("billing.heading")}</h3>
                    <AddressFields prefix="billing" value={billing} onChange={changeAddress("billing")} errors={errors} t={t} />
                  </div>
                ) : null}
              </div>
            </fieldset>

            {stitched.length > 0 ? (
              <fieldset className={section}>
                <legend className={legend}>{t("measure.heading")}</legend>
                <p className="type-body measure mt-2">{t("measure.intro")}</p>
                <div className="mt-4 flex flex-col gap-6">
                  {stitched.map((line) => (
                    <div key={line.id} role="group" aria-label={t("measure.for", { name: line.name })} className="flex flex-col gap-3">
                      <h3 className="type-body font-semibold">{t("measure.for", { name: line.name })}</h3>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {MEASUREMENT_FIELDS.filter((f) => !(line.sleeveless && "sleeve" in f)).map((f) => {
                          const errorKey = `measure.${line.id}.${f.key}`;
                          const code = errors[errorKey];
                          return (
                            <Field
                              key={f.key}
                              id={`m-${line.id}-${f.key}`}
                              label={t(`m.${f.key}`)}
                              help={t(`m.${f.key}.hint`)}
                              inputMode="decimal"
                              maxLength={6}
                              value={measure[line.id]?.[f.key] ?? ""}
                              onChange={(e) => {
                                touch(setMeasure)({ ...measure, [line.id]: { ...measure[line.id], [f.key]: e.target.value } });
                                dropErrors([errorKey]);
                              }}
                              error={code ? t(`err.${code}`, { min: f.min, max: f.max }) : undefined}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>
            ) : null}

            <fieldset className={section}>
              <legend className={legend}>{t("gift.heading")}</legend>
              <div className="mt-4 flex flex-col gap-3">
                <label className={radio}>
                  <input type="checkbox" checked={wrap} onChange={(e) => touch(setWrap)(e.target.checked)} className="size-5 accent-peacock" />
                  {t("gift.wrap")}
                </label>
                {wrap ? (
                  <>
                    <div className="flex flex-col">
                      <label htmlFor="gift-message" className="type-label mb-2 font-medium">
                        {t("gift.message")}
                      </label>
                      <textarea
                        id="gift-message"
                        rows={3}
                        maxLength={200}
                        value={giftMessage}
                        onChange={(e) => touch(setGiftMessage)(e.target.value)}
                        aria-describedby="gift-message-help"
                        className="type-body rounded-control border border-field-border bg-ivory px-3 py-2 text-ink"
                      />
                      <p id="gift-message-help" className="type-label mt-2 text-muted">
                        {t("gift.message.help")}
                      </p>
                    </div>
                    <label className={radio}>
                      <input type="checkbox" checked={hidePrices} onChange={(e) => touch(setHidePrices)(e.target.checked)} className="size-5 accent-peacock" />
                      {t("gift.hide")}
                    </label>
                    <p className="type-label text-muted">{t("gift.note")}</p>
                  </>
                ) : null}
              </div>
            </fieldset>

            <BenefitsPanel t={t} view={view} selection={selection} busy={benefitBusy} rejection={rejection} onChange={changeBenefits} onEdit={editBenefit} joinHref="/membership" />

            <Button type="submit" className="w-full">
              {t("step.continue")}
            </Button>
          </div>

          {onPayment ? (
            <>
              <section aria-labelledby="co-step-title" className={section}>
                <p className="type-label text-muted">{t("review.intro")}</p>
                <dl className="type-body mt-3 flex flex-col divide-y divide-sage">
                  <ReviewRow label={t("review.address")} change={t("review.change")} changeAria={t("review.changeAria", { what: t("review.address") })} onChange={toDelivery}>
                    {deliveryTo ? addressText(deliveryTo as AddressData) : ""}
                  </ReviewRow>
                  <ReviewRow label={t("review.billing")} change={t("review.change")} changeAria={t("review.changeAria", { what: t("review.billing") })} onChange={toDelivery}>
                    {billingOn ? addressText(billing as AddressData) : t("review.billingSame")}
                  </ReviewRow>
                  <ReviewRow label={t("review.gift")} change={t("review.change")} changeAria={t("review.changeAria", { what: t("review.gift") })} onChange={toDelivery}>
                    <GiftLines t={t} wrap={wrap} message={giftMessage} hidePrices={hidePrices} none={t("review.giftNone")} />
                  </ReviewRow>
                  {free ? null : (
                    <div className="grid grid-cols-[8rem_1fr] gap-3 py-3">
                      <dt className="font-semibold">{t("review.method")}</dt>
                      <dd>{[t(`method.${method}`), detail].filter(Boolean).join(" · ")}</dd>
                    </div>
                  )}
                </dl>
              </section>

              <fieldset className={section}>
                <legend className={legend}>{t("pay.heading")}</legend>
                {free ? <p className="type-body mt-2">{t("pay.free")}</p> : <p className="type-label mt-2 text-muted">{t("pay.note")}</p>}
                <div className={cn("mt-4", free && "hidden")}>
                  <div role="radiogroup" aria-label={t("method.label")} className="flex flex-col">
                    <p className="type-body mb-1 font-semibold">{t("method.label")}</p>
                    {PAYMENT_METHODS.map((m) => (
                      <label key={m} className={radio}>
                        <input
                          type="radio"
                          name="method"
                          checked={method === m}
                          onChange={() => {
                            setMethod(m);
                            setMockErrors({});
                          }}
                          className="size-5 accent-peacock"
                        />
                        {t(`method.${m}`)}
                      </label>
                    ))}
                  </div>
                  <MockPayment method={method} value={mock} errors={mockErrors} onChange={changeMock} t={t} />
                </div>
                <Button type="submit" pending={working} pendingLabel={t("pay.working")} className="mt-6 w-full">
                  {free ? t("pay.buttonFree") : t("pay.button", { total: formatInr(view.payablePaise) })}
                </Button>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
                  <button type="button" onClick={toDelivery} className="type-label inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                    {t("step.back")}
                  </button>
                  <a href="/terms" target="_blank" rel="noopener" className="type-label inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                    {t("terms.link")}
                  </a>
                </div>
              </fieldset>

              {/* Not part of buying. It stands in for the bank's answer, so it is set apart and labelled as a demo. */}
              {free ? null : (
                <section aria-labelledby="co-demo" className="min-w-0 rounded-panel border-2 border-dashed border-madder bg-parchment p-5">
                  <h3 id="co-demo" className="type-body font-semibold text-madder">
                    {t("demo.heading")}
                  </h3>
                  <p className="type-label mt-1 text-muted">{t("demo.note")}</p>
                  <div role="radiogroup" aria-label={t("sim.label")} className="mt-2 flex flex-col">
                    <p className="type-label font-semibold">{t("sim.label")}</p>
                    {(["SUCCESS", "FAILURE"] as const).map((o) => (
                      <label key={o} className={radio}>
                        <input type="radio" name="outcome" checked={outcome === o} onChange={() => setOutcome(o)} className="size-5 accent-peacock" />
                        {t(`sim.${o}`)}
                      </label>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : null}
        </form>

        <aside aria-labelledby="co-summary" className="rounded-panel bg-parchment p-5 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="co-summary" className="type-section text-peacock">
              {t("summary.heading")}
            </h2>
            <Link href={bagHref} className="type-label font-medium text-peacock underline underline-offset-4">
              {t("summary.edit")}
            </Link>
          </div>
          <ul className="mt-4 flex flex-col divide-y divide-sage">
            {summary.lines.map((l) => (
              <li key={l.id} className="grid grid-cols-[4rem_1fr_auto] gap-3 py-3">
                <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                  {l.imageUrl ? <Image src={l.imageUrl} srcSet={l.imageSrcSet} alt="" fill sizes="4rem" className="object-cover" /> : null}
                </div>
                <div className="type-label min-w-0">
                  <p className="type-body font-semibold">{l.name}</p>
                  <p className="text-muted">{[l.colour, l.size, l.stitching, l.customColour, t("summary.qty", { n: l.quantity })].filter(Boolean).join(" · ")}</p>
                </div>
                <p className="type-body font-semibold tabular-nums">{formatInr(l.totalPaise)}</p>
              </li>
            ))}
          </ul>
          {wrap ? (
            <div className="mt-1 border-t border-sage pt-3">
              <h3 className="type-body font-semibold">{t("summary.giftHeading")}</h3>
              <div className="type-label mt-1 flex flex-col gap-1">
                <GiftLines t={t} wrap={wrap} message={giftMessage} hidePrices={hidePrices} none="" summary />
              </div>
            </div>
          ) : null}
          <dl className="type-body mt-3 flex flex-col gap-2 border-t border-gold pt-3">
            {view.discountPaise > 0 || view.pointsPaise > 0 || view.couponPaise > 0 ? (
              <div className="flex justify-between gap-4">
                <dt>{t("summary.gross")}</dt>
                <dd className="tabular-nums">{formatInr(view.grossPaise)}</dd>
              </div>
            ) : null}
            {view.discountPaise > 0 ? (
              <div className="flex justify-between gap-4">
                <dt>{t("summary.offer")}</dt>
                <dd className="tabular-nums">−{formatInr(view.discountPaise)}</dd>
              </div>
            ) : null}
            {view.pointsPaise > 0 ? (
              <div className="flex justify-between gap-4">
                <dt>{t("summary.points")}</dt>
                <dd className="tabular-nums">−{formatInr(view.pointsPaise)}</dd>
              </div>
            ) : null}
            {view.couponPaise > 0 ? (
              <div className="flex justify-between gap-4">
                <dt>{t("summary.gift")}</dt>
                <dd className="tabular-nums">−{formatInr(view.couponPaise)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4">
              <dt>{t("summary.delivery")}</dt>
              <dd>{t("summary.free")}</dd>
            </div>
            <div className="flex justify-between gap-4 font-semibold">
              <dt>{t("summary.total")}</dt>
              <dd className="tabular-nums" aria-live="polite">
                {formatInr(view.payablePaise)}
              </dd>
            </div>
          </dl>
          <p className="type-label mt-2 text-muted">{t("summary.tax", { tax: formatInr(view.taxPaise) })}</p>
          <p className="type-label mt-1 text-muted">{t("summary.date", { date: summary.deliveryLabel })}</p>
        </aside>
      </div>
    </div>
  );
}

function ReviewRow({ label, change, changeAria, onChange, children }: { label: string; change: string; changeAria: string; onChange: () => void; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr_auto] gap-3 py-3">
      <dt className="font-semibold">{label}</dt>
      <dd className="min-w-0">{children}</dd>
      <dd>
        <button type="button" onClick={onChange} aria-label={changeAria} className="type-label min-h-11 text-peacock underline underline-offset-4">
          {change}
        </button>
      </dd>
    </div>
  );
}

/** The gift choices as short lines. `none` is the words for "no wrapping"; the order summary passes nothing and shows nothing then. */
function GiftLines({ t, wrap, message, hidePrices, none, summary = false }: { t: (key: string, values?: Record<string, string | number>) => string; wrap: boolean; message: string; hidePrices: boolean; none: string; summary?: boolean }) {
  if (!wrap) return none ? <p>{none}</p> : null;
  const text = message.trim();
  return (
    <>
      <p>{t("summary.giftWrap")}</p>
      {text ? <p className="break-words">{t("summary.giftMessage", { message: text })}</p> : summary ? null : <p className="text-muted">{t("summary.giftMessageNone")}</p>}
      {hidePrices ? <p>{t("summary.giftHide")}</p> : null}
    </>
  );
}

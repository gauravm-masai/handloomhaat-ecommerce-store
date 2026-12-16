"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { formatInr } from "@/lib/money";
import { saveOfferAction, testCheckoutAction } from "@/modules/marketing/actions";
import type { listOfferRows, OfferRow, TestResult } from "@/modules/marketing/offers";
import { audienceLabel, AUDIENCES, PERSONAS, toIstInput } from "@/modules/marketing/rules";
import { ProductPicker } from "../catalog/shared";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import type { ActionNotice } from "./types";
import { Check, PROBLEMS, Select, Status, toggle, useRun } from "./shared";

type Data = Awaited<ReturnType<typeof listOfferRows>> & { canCode: boolean };

export function OfferDirectory(data: Data) {
  const [open, setOpen] = useState<OfferRow | null | "test" | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const done = (text: string) => {
    setNotice(text);
    setOpen(undefined);
  };
  return (
    <>
      <PageHeading
        title="Offers & coupons"
        action={
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setOpen("test")}>
              Test checkout
            </Button>
            <Button variant="accent" onClick={() => setOpen(null)}>
              ＋ Create offer
            </Button>
          </div>
        }
      />
      <Status notice={notice} />
      <Panel>
        {data.offers.length === 0 ? (
          <p className="type-body p-10 text-center">There are no offers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Offers and coupons</caption>
              <thead className="bg-sage">
                <tr>
                  {["Offer", "Benefit", "Audience", "Uses", "Status"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.offers.map((o) => (
                  <tr key={o.id} className="border-t border-parchment">
                    <td className={td}>
                      <span className="block font-semibold">{o.name}</span>
                      <span className="block text-muted">{[o.code ?? "Automatic", o.campaignName].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={td}>{o.type === "PERCENT" ? `${o.value}%` : formatInr(Math.round(o.value * 100))}</td>
                    <td className={td}>{audienceLabel(o.audience)}</td>
                    <td className={td}>
                      {o.used} / {o.exhausted ? 0 : o.totalLimit || "No limit"}
                    </td>
                    <td className={td}>
                      <Pill tone={o.status === "Live" || o.status === "Scheduled" ? "plain" : "off"}>{o.status}</Pill>
                    </td>
                    <td className={`${td} text-right`}>
                      <button type="button" className={textButton} aria-label={`Edit ${o.name}`} onClick={() => setOpen(o)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {open === "test" ? <TestCheckout data={data} onClose={() => setOpen(undefined)} /> : null}
      {open !== undefined && open !== "test" ? <OfferForm offer={open} data={data} onClose={() => setOpen(undefined)} onDone={done} /> : null}
    </>
  );
}

function OfferForm({ offer, data, onClose, onDone }: { offer: OfferRow | null; data: Data; onClose: () => void; onDone: ActionNotice }) {
  const [f, setForm] = useState(() => ({
    name: offer?.name ?? "",
    code: offer?.code ?? "",
    campaignId: offer?.campaignId ?? "",
    type: offer?.type ?? "PERCENT",
    value: String(offer?.value ?? 10),
    audience: offer?.audience ?? "EVERYONE",
    minSpend: String(offer?.minSpend ?? 0),
    cap: String(offer?.cap ?? 0),
    startsAt: offer?.startsAt ?? toIstInput(new Date()),
    endsAt: offer?.endsAt ?? toIstInput(new Date(Date.now() + 30 * 86_400_000)),
    totalLimit: String(offer?.totalLimit ?? 0),
    perCustomerLimit: String(offer?.perCustomerLimit ?? 0),
  }));
  const [productIds, setProducts] = useState(offer?.productIds ?? []);
  const [collectionIds, setCollections] = useState(offer?.collectionIds ?? []);
  const { problem, pending, run } = useRun(onDone);
  const field = (name: keyof typeof f, label: string, type = "text") => <Field label={label} type={type} value={f[name]} onChange={(e) => setForm({ ...f, [name]: e.target.value })} />;
  const select = (name: keyof typeof f, label: string, options: readonly { value: string; label: string }[]) => (
    <Select label={label} options={options} value={f[name]} onChange={(e) => setForm({ ...f, [name]: e.target.value })} />
  );
  const save = (publish: boolean, notice: string) =>
    run(
      () =>
        saveOfferAction(offer?.id ?? null, offer?.version ?? 0, {
          ...f,
          campaignId: f.campaignId || null,
          value: Number(f.value),
          minSpend: Number(f.minSpend),
          cap: Number(f.cap),
          totalLimit: Number(f.totalLimit),
          perCustomerLimit: Number(f.perCustomerLimit),
          productIds,
          collectionIds,
          publish,
        }),
      notice,
    );
  const campaigns = [{ value: "", label: "Independent" }, ...data.campaigns.map((c) => ({ value: c.id, label: c.name }))];
  if (offer?.campaignId && !data.campaigns.some((c) => c.id === offer.campaignId)) campaigns.push({ value: offer.campaignId, label: `${offer.campaignName} (inactive)` });

  return (
    <Dialog title={offer ? "Edit offer" : "New offer"} onClose={onClose}>
      {field("name", "Offer name")}
      <div className="grid gap-4 sm:grid-cols-2">
        {data.canCode ? field("code", "Code (empty for automatic)") : <Note>Your role can create automatic offers only.</Note>}
        {select("campaignId", "Campaign", campaigns)}
        {select("type", "Discount", [{ value: "FIXED", label: "Fixed amount (₹)" }, { value: "PERCENT", label: "Percentage" }])}
        {field("value", f.type === "FIXED" ? "Value (₹)" : "Value (%)", "number")}
        {select("audience", "Audience", AUDIENCES)}
        {field("minSpend", "Minimum eligible spend (₹)", "number")}
        {field("cap", "Maximum discount (₹)", "number")}
        {field("totalLimit", "Total uses", "number")}
        {field("perCustomerLimit", "Uses per shopper", "number")}
        {field("startsAt", "Starts (IST)", "datetime-local")}
        {field("endsAt", "Ends (IST)", "datetime-local")}
      </div>
      <p className="type-label text-muted">Zero means no cap or limit. Only confirmed orders use up a limit.</p>
      <fieldset>
        <legend className="type-label font-semibold">Eligible collections</legend>
        {data.collections.map((c) => (
          <Check key={c.id} label={c.name} checked={collectionIds.includes(c.id)} onChange={(on) => setCollections(toggle(collectionIds, c.id, on))} />
        ))}
      </fieldset>
      <ProductPicker legend="Eligible products" products={data.products} chosen={productIds} onChange={setProducts} />
      <Note>With no collection and no product chosen, the offer covers all merchandise. Stitching and colour charges are never discounted.</Note>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" pending={pending} onClick={() => save(false, offer ? "Offer taken offline." : "Offer saved offline.")}>
          {offer ? "Save offline" : "Save draft"}
        </Button>
        <Button variant="accent" pending={pending} onClick={() => save(true, "Offer published.")}>
          Publish
        </Button>
      </div>
    </Dialog>
  );
}

function TestCheckout({ data, onClose }: { data: Data; onClose: () => void }) {
  const [f, setForm] = useState({ persona: "gold", code: "", item0: data.products[0]?.id ?? "", rupees0: "5000", item1: data.products[1]?.id ?? "", rupees1: "3000", points: "0", available: "400", fees: "0", previousUses: "0" });
  const [result, setResult] = useState<TestResult | null>(null);
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const field = (name: keyof typeof f, label: string, type = "number") => <Field label={label} type={type} value={f[name]} onChange={(e) => setForm({ ...f, [name]: e.target.value })} />;
  const select = (name: keyof typeof f, label: string, options: readonly { value: string; label: string }[]) => (
    <Select label={label} options={options} value={f[name]} onChange={(e) => setForm({ ...f, [name]: e.target.value })} />
  );
  const items = [{ value: "", label: "No item" }, ...data.products.map((p) => ({ value: p.id, label: p.name }))];
  const check = () =>
    startTransition(async () => {
      setProblem("");
      setResult(null);
      const answer = await testCheckoutAction({
        persona: f.persona,
        code: f.code,
        lines: [
          { productId: f.item0, rupees: Number(f.rupees0) },
          { productId: f.item1, rupees: Number(f.rupees1) },
        ],
        points: Number(f.points),
        available: Number(f.available),
        fees: Number(f.fees),
        previousUses: Number(f.previousUses),
      });
      if ("totalPaise" in answer) setResult(answer);
      else if (answer.problem === "member") setProblem("A member-only item is in this bag. A guest or non-member cannot buy it.");
      else setProblem(answer.problem === "bag" ? "Choose at least one item with an amount." : PROBLEMS[answer.problem]);
    });

  return (
    <Dialog title="Test checkout" onClose={onClose}>
      <p className="type-label text-muted">Uses the real published offers and the same calculation as the cart. Nothing is saved and no price changes.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {select("persona", "Shopper", PERSONAS)}
        {field("code", "Coupon code", "text")}
        {select("item0", "Item 1", items)}
        {field("rupees0", "Item 1 amount (₹)")}
        {select("item1", "Item 2", items)}
        {field("rupees1", "Item 2 amount (₹)")}
        {field("points", "Points to redeem")}
        {field("available", "Points available")}
        {field("fees", "Stitching and colour fees (₹)")}
        {field("previousUses", "Times this shopper used the code")}
      </div>
      <Button variant="accent" pending={pending} pendingLabel="Checking…" onClick={check}>
        Calculate
      </Button>
      {problem ? <Alert>{problem}</Alert> : null}
      {result ? (
        <div role="status" className="rounded-panel bg-sage p-4">
          <p className="type-label font-semibold">{result.applied ? `${result.applied.name} · −${formatInr(result.applied.savingPaise)}` : "No discount"}</p>
          <p className="type-label">{result.pointsUsed} points used on items without a discount.</p>
          <ul className="type-label">
            {result.lines.map((l, i) => (
              <li key={i}>
                {l.name}: {formatInr(l.paidPaise)}
              </li>
            ))}
          </ul>
          <p className="type-section text-peacock">Total {formatInr(result.totalPaise)}</p>
          {result.notes.map((n) => (
            <p key={n} className="type-label text-muted">
              {n}
            </p>
          ))}
        </div>
      ) : null}
    </Dialog>
  );
}

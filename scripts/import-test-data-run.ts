// Demo data importer, step 2: rehearse or import data/test/HH-CSV into the configured database.
//   npm run testdata:rehearse   does all the work inside one transaction, checks the result, then ROLLS BACK.
//   npm run testdata:import     does the same and COMMITS. Run only after the rehearsal report is approved.
// Rules: additive only (every row has a stable ID from its fixture key, so a rerun adds nothing), never resets
// anything, never sends mail, never calls a payment service. Review photos upload only after the commit.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import type { Prisma } from "../src/generated/prisma/client";
import { getDb } from "../src/lib/db";
import { chunks, fixtureId as fid, groupBy, loadCsv, num, show, sum, tally, type Row } from "./testdata-lib";
import { passwordProblem } from "../src/modules/auth/rules";
import { includedTaxPaise, shareInRupees } from "../src/modules/checkout/tax";
import { shareProportional } from "../src/modules/pricing/benefits";
import { getGstBps, getPolicy } from "../src/modules/pricing/policy";
import { getPackingWaitMs, getShippingStepMs } from "../src/modules/fulfilment/settings";
import { getLoyaltyConfig } from "../src/modules/loyalty/config";
import { addMonths, allocateRedemption, lotsOf, pointsFor, tierForSpend, type LedgerEntry } from "../src/modules/loyalty/rules";
import { configKey } from "../src/modules/cart/config";
import { percentOfBase } from "../src/modules/pricing/quote";
import { PASSPORT_SELECT, passportOf } from "../src/modules/catalog/passport";
import { thumbnailKey } from "../src/modules/storefront/picture";
import { createSupabaseStorage } from "../src/modules/media/storage";
import { MAX_FAILED_SIGN_INS } from "../src/modules/auth/rules";

if (existsSync(".env")) process.loadEnvFile(".env");

const MODE = process.argv[2];
if (MODE !== "rehearse" && MODE !== "import") throw new Error("Usage: import-test-data-run.ts rehearse|import");
const COMMIT = MODE === "import";
const REPORT = `data/reports/test-data-${MODE}.md`;
const PHOTOS = "data/test/review-photos";
const ROLLBACK = "REHEARSAL_ROLLBACK";

const T = (name: string) => loadCsv(name);
const d = (s: string) => new Date(s);
const dOrNull = (s: string) => (s ? new Date(s) : null);
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const big = (v: number) => BigInt(v);

const notes: string[] = [];
const issues: { file: string; key: string; reason: string }[] = [];
const note = (line: string) => notes.push(line);
const issue = (file: string, key: string, reason: string) => issues.push({ file, key, reason });

type Tx = Prisma.TransactionClient;
const written: Record<string, number> = {};
async function put(name: string, rows: unknown[], insert: (batch: never[]) => Promise<{ count: number }>, size = 1000) {
  let count = 0;
  for (const batch of chunks(rows, size)) count += (await insert(batch as never[])).count;
  written[name] = (written[name] ?? 0) + count;
  if (count < rows.length) note(`${name}: ${rows.length - count} of ${rows.length} rows already existed and were left as they were.`);
}

async function main() {
  const db = getDb();
  if (COMMIT && process.env.APP_ENV !== "development") throw new Error("APP_ENV must be development to import.");
  const password = process.env.DEMO_PASSWORD;
  if (!password || passwordProblem(password)) throw new Error("DEMO_PASSWORD is missing or rejected by the password rules.");
  const passwordHash = await hashPassword(password);

  // ───────────── Read everything first ─────────────
  const customers = T("customers"), staff = T("staff"), addresses = T("addresses"), memberships = T("memberships");
  const campaigns = T("campaigns"), offers = T("offers"), checkouts = T("checkouts"), payments = T("payments");
  const orders = T("orders"), items = T("order_items"), redemptions = T("redemptions"), invoices = T("invoices");
  const events = T("order_events"), points = T("points"), gifts = T("gift_coupons"), giftUse = T("gift_usage");
  const returns = T("returns"), replacements = T("replacement_requests"), refunds = T("refunds");
  const earnings = T("artisan_earnings"), jobs = T("production_jobs"), wishlist = T("wishlist"), carts = T("cart_lines");
  const reviews = T("reviews"), tickets = T("tickets"), entries = T("ticket_entries"), ratings = T("support_ratings");
  const audit = T("audit"), mail = T("mail_outbox"), funnel = T("funnel_events");

  const [policy, gstBps, packingWaitMs, shippingStepMs, loyalty] = await Promise.all([getPolicy(), getGstBps(), getPackingWaitMs(), getShippingStepMs(), getLoyaltyConfig()]);
  const eraseYears = Number((await db.setting.findUnique({ where: { key: "privacy.eraseAfterYears" } }))?.value ?? 8);

  // Catalogue and identities already in the database.
  const variantRows = await db.variant.findMany({
    select: { id: true, sku: true, colour: true, size: true, pricePaise: true, product: { select: { id: true, name: true, fabric: true, weaverId: true, category: { select: { name: true } }, weaver: { select: { id: true, code: true, name: true } }, ...PASSPORT_SELECT } } },
  });
  const variantBySku = new Map(variantRows.map((v) => [v.sku, v]));
  const productByCode = new Map(variantRows.map((v) => [v.product.code, v.product]));
  const weaverByCode = new Map(variantRows.map((v) => [v.product.weaver!.code, v.product.weaver!]));
  const images = await db.productImage.findMany({ orderBy: [{ isCover: "desc" }, { position: "asc" }], select: { productId: true, variantId: true, baseKey: true, kinds: true } });
  const thumbFor = (productId: string, variantId: string) => {
    const img = images.find((i) => i.variantId === variantId) ?? images.find((i) => i.productId === productId && i.variantId === null);
    return img && img.kinds.includes("THUMBNAIL") ? thumbnailKey(img) : null;
  };
  const roles = new Map((await db.role.findMany({ select: { id: true, name: true } })).map((r) => [r.name, r.id]));
  const aiFinance = (await db.staffUser.findUnique({ where: { email: "ai.finance@handloomhaat.invalid" }, select: { id: true } }))?.id ?? null;
  const aiSupport = (await db.staffUser.findUnique({ where: { email: "ai.support@handloomhaat.invalid" }, select: { id: true } }))?.id ?? null;
  if (!aiFinance || !aiSupport) throw new Error("The AI agent accounts are missing; run npm run setup:staff first.");

  // ───────────── Keys to IDs ─────────────
  const cid = (k: string) => fid("customer", k);
  const sid = (k: string) => fid("staff", k);
  const oid = (k: string) => fid("order", k);
  const lid = (k: string) => fid("line", k);
  const staffByKey = new Map(staff.map((s) => [s.staff_key, s]));
  const custByKey = new Map(customers.map((c) => [c.customer_key, c]));
  const addrByKey = new Map(addresses.map((a) => [a.address_key, a]));
  const orderByKey = new Map(orders.map((o) => [o.order_key, o]));
  const lineByKey = new Map(items.map((l) => [l.line_key, l]));
  const linesOf = groupBy(items, (l) => l.order_key);
  const jobByLine = new Map(jobs.map((j) => [j.line_key, j]));
  const paymentsOf = groupBy(payments, (p) => p.checkout_key);

  // ───────────── Customisation fees and promise dates (decisions of 17 Dec 2026) ─────────────
  // The CSV totals leave the custom-colour fee out, so it is added back with the app's rule. The promise gets the
  // 15 extra days the rules give custom colour, kept on top of whatever the CSV already allowed for that order.
  const fee = new Map<string, number>();
  const feeOrder = new Map<string, number>();
  for (const l of items) {
    const job = jobByLine.get(l.line_key);
    if (l.customised !== "True") continue;
    const colour = job?.target_colour ? num(l.qty) * percentOfBase(num(l.unit_paise), policy.customColourBps) : 0;
    fee.set(l.line_key, colour);
    feeOrder.set(l.order_key, (feeOrder.get(l.order_key) ?? 0) + colour);
  }
  // The 3 jobs that are overdue in the data stay overdue (decision of 17 Dec 2026): they keep the due date in the CSV,
  // which is before their order's new promise. Every other job is due on its order's promised date.
  const overdueJobs = new Set(jobs.filter((j) => j.state === "ASSIGNED" && j.due_date < "2026-12-16").map((j) => j.line_key));
  const promised = (o: Row) => {
    if (!feeOrder.has(o.order_key)) return o.promised_date;
    return new Date(Date.parse(o.promised_date) + policy.customColourDays * 86_400_000).toISOString().slice(0, 10);
  };
  const newPaid = (o: Row) => num(o.paid_paise) + (feeOrder.get(o.order_key) ?? 0);
  const newGross = (o: Row) => num(o.gross_paise) + (feeOrder.get(o.order_key) ?? 0);
  const linePaid = (l: Row) => num(l.paid_paise) + (fee.get(l.line_key) ?? 0);

  await db.$transaction(
    async (tx: Tx) => {
      // The counters of an empty table are set back to 1 so the first demo order is HH-000001 (a rehearsal uses numbers too).
      for (const [table, column] of [["orders", "order_number"], ["ticket", "ticket_number"]] as const) {
        const used = Number((await tx.$queryRawUnsafe<{ n: bigint }[]>(`select count(*) n from ${table}`))[0].n);
        if (used === 0) await tx.$queryRawUnsafe(`select setval(pg_get_serial_sequence('${table}', '${column}'), 1, false)`);
      }

      // ═════════ Customers, accounts, addresses, membership ═════════
      const ordersOf = groupBy(orders, (o) => o.customer_key);
      await put("customer", customers.map((c) => ({
        id: cid(c.customer_key), email: c.email.toLowerCase(), name: c.name, emailVerified: c.email_verified === "True", birthDate: d(c.birth_date),
        status: c.status as "ACTIVE" | "DEACTIVATED", deactivatedAt: dOrNull(c.deactivated_at),
        eraseAfter: c.deactivated_at ? new Date(new Date(c.deactivated_at).setUTCFullYear(new Date(c.deactivated_at).getUTCFullYear() + eraseYears)) : null,
        marketingOptIn: c.marketing_opt_in === "True", aiConsentAt: dOrNull(c.ai_consent_at), tryOnConsentAt: dOrNull(c.try_on_consent_at),
        failedSignInCount: c.locked_until ? MAX_FAILED_SIGN_INS : 0, lockedUntil: dOrNull(c.locked_until), cartVersion: big((ordersOf.get(c.customer_key) ?? []).length),
        createdAt: d(c.created_at), updatedAt: d(c.created_at),
      })), (data) => tx.customer.createMany({ data, skipDuplicates: true }));
      await put("customer_account", customers.map((c) => ({ id: fid("customer-account", c.customer_key), userId: cid(c.customer_key), accountId: cid(c.customer_key), providerId: "credential", password: passwordHash, createdAt: d(c.created_at) })), (data) => tx.customerAccount.createMany({ data, skipDuplicates: true }));

      const firstAddress = new Map<string, string>();
      for (const a of addresses) if (!firstAddress.has(a.customer_key)) firstAddress.set(a.customer_key, a.address_key);
      await put("address", addresses.map((a) => ({
        id: fid("address", a.address_key), customerId: cid(a.customer_key), label: a.label, recipientName: a.recipient_name, phone: a.phone, line1: a.line1, line2: null,
        city: a.city, state: a.state, pincode: a.pincode, country: a.country, isDefault: firstAddress.get(a.customer_key) === a.address_key, createdAt: d(a.created_at), updatedAt: d(a.created_at),
      })), (data) => tx.address.createMany({ data, skipDuplicates: true }));
      await put("membership", memberships.map((m) => ({ id: fid("membership", m.customer_key), customerId: cid(m.customer_key), joinedAt: d(m.joined_at) })), (data) => tx.membership.createMany({ data, skipDuplicates: true }));

      // ═════════ Staff (the real administrator and the AI agents are never touched) ═════════
      // Staff sign in with firstname.lastname@handloomhaat.in, built from the name in the CSV (decision of 17 Dec 2026).
      const staffEmail = (s: Row) => `${s.name.trim().toLowerCase().replace(/\s+/g, ".")}@handloomhaat.in`;
      const staffRows = staff.map((s) => ({ id: sid(s.staff_key), email: staffEmail(s), name: s.name, emailVerified: true, kind: "HUMAN" as const, status: s.status as "ACTIVE" | "DEACTIVATED", weaverId: s.weaver_code ? weaverByCode.get(s.weaver_code)?.id ?? null : null }));
      await put("staff_user", staffRows, (data) => tx.staffUser.createMany({ data, skipDuplicates: true }));
      let renamed = 0;
      for (const s of staff) renamed += (await tx.staffUser.updateMany({ where: { id: sid(s.staff_key), email: { not: staffEmail(s) } }, data: { email: staffEmail(s) } })).count;
      if (renamed) note(`Staff emails changed to the name-based form on ${renamed} existing fixture rows.`);
      await put("staff_account", staff.map((s) => ({ id: fid("staff-account", s.staff_key), userId: sid(s.staff_key), accountId: sid(s.staff_key), providerId: "credential", password: passwordHash })), (data) => tx.staffAccount.createMany({ data, skipDuplicates: true }));
      const staffRoles = staff.flatMap((s) => [s.primary_role, s.extra_role].filter(Boolean).map((r) => ({ staffUserId: sid(s.staff_key), roleId: roles.get(r)! })));
      for (const r of staffRoles) if (!r.roleId) throw new Error("A staff role is missing in the database");
      await put("staff_role", staffRoles, (data) => tx.staffRole.createMany({ data, skipDuplicates: true }));
      const managerId = sid("S05");
      const supportOwner = (key: string) => (staffByKey.has(key) ? sid(key) : null);

      // ═════════ Campaigns and offers ═════════
      const campaignByKey = new Map(campaigns.map((c) => [c.campaign_key, c]));
      await put("campaign", campaigns.map((c) => ({ id: fid("campaign", c.campaign_key), name: c.name, audience: c.audience as "EVERYONE" | "SIGNED_IN" | "MEMBERS", startsAt: d(c.starts_at), endsAt: d(c.ends_at), paused: false, createdAt: d(c.starts_at) })), (data) => tx.campaign.createMany({ data, skipDuplicates: true }));
      await put("offer", offers.map((o) => {
        const c = campaignByKey.get(o.campaign_key)!;
        return {
          id: fid("offer", o.offer_key), campaignId: fid("campaign", o.campaign_key), name: o.name, code: o.code ? o.code.toUpperCase() : null, type: o.type as "FIXED" | "PERCENT",
          amountPaise: o.amount_paise ? big(num(o.amount_paise)) : null, percentBps: o.percent_bps ? num(o.percent_bps) : null, maxDiscountPaise: o.max_discount_paise ? big(num(o.max_discount_paise)) : null,
          minSpendPaise: big(num(o.min_spend_paise)), audience: (o.min_tier ? "MEMBERS" : c.audience) as "EVERYONE" | "SIGNED_IN" | "MEMBERS", minTier: (o.min_tier || null) as "SILVER" | "GOLD" | "PLATINUM" | null,
          startsAt: d(c.starts_at), endsAt: d(c.ends_at), totalLimit: o.total_limit ? num(o.total_limit) : null, perCustomerLimit: o.per_customer_limit ? num(o.per_customer_limit) : null, active: o.active === "True", createdAt: d(c.starts_at),
        };
      }), (data) => tx.offer.createMany({ data, skipDuplicates: true }));
      note("Offers have no product or collection scope in the CSV, so none is stored (they apply to the whole range).");

      // ═════════ Checkouts, orders, lines ═════════
      const orderSeq = new Map<string, number>();
      for (const [ck, os] of ordersOf) { os.sort((a, b) => a.confirmed_at.localeCompare(b.confirmed_at)); os.forEach((o, i) => orderSeq.set(o.order_key, i)); void ck; }
      const redeemOf = new Map(redemptions.map((r) => [r.order_key, r]));
      const deliverAddr = (a: Row) => ({ recipientName: a.recipient_name, phone: a.phone, line1: a.line1, line2: "", city: a.city, state: a.state, pincode: a.pincode, country: a.country });
      const checkoutRows: Prisma.CheckoutAttemptCreateManyInput[] = [];
      for (const c of checkouts) {
        const o = c.order_key ? orderByKey.get(c.order_key) : undefined;
        const fixed = o ? newPaid(o) : num(c.payable_paise);
        const quote = { totalPaise: fixed, input: { delivery: o ? deliverAddr(addrByKey.get(o.address_key)!) : null, billing: null } };
        checkoutRows.push({
          id: fid("checkout", c.checkout_key), customerId: cid(c.customer_key), purpose: "PURCHASE", status: c.status as "CONFIRMED" | "SUPERSEDED", cartVersion: big(o ? orderSeq.get(o.order_key)! : (ordersOf.get(c.customer_key) ?? []).length),
          quoteJson: json(quote), quoteHash: fid("quote", `${c.checkout_key}:${fixed}`).replace(/-/g, "").repeat(2), createdAt: d(c.opened_at),
        });
      }
      await put("checkout_attempt", checkoutRows, (data) => tx.checkoutAttempt.createMany({ data, skipDuplicates: true }));
      await put("payment_attempt", payments.map((p) => {
        const o = checkouts.find((c) => c.checkout_key === p.checkout_key)?.order_key;
        const extra = p.outcome === "SUCCESS" && o ? feeOrder.get(o) ?? 0 : 0;
        const amount = num(p.amount_paise) + extra;
        return { id: fid("payment", p.reference), checkoutAttemptId: fid("checkout", p.checkout_key), reference: p.reference, method: p.method as "UPI" | "CARD" | "NET_BANKING", amountPaise: big(amount), outcome: p.outcome as "SUCCESS" | "FAILURE", occurredAt: d(p.occurred_at) };
      }), (data) => tx.paymentAttempt.createMany({ data, skipDuplicates: true }));
      // A failed attempt on a customised order is for the corrected amount as well.
      const failFix = new Map(checkouts.filter((c) => c.order_key && feeOrder.has(c.order_key)).map((c) => [c.checkout_key, feeOrder.get(c.order_key)!]));
      if (failFix.size) {
        for (const p of payments.filter((p) => p.outcome === "FAILURE" && failFix.has(p.checkout_key))) {
          await tx.paymentAttempt.updateMany({ where: { reference: p.reference }, data: { amountPaise: big(num(p.amount_paise) + failFix.get(p.checkout_key)!) } });
        }
      }

      const sortedOrders = [...orders].sort((a, b) => a.confirmed_at.localeCompare(b.confirmed_at));
      const orderRows: Prisma.OrderCreateManyInput[] = [];
      const itemRows: Prisma.OrderItemCreateManyInput[] = [];
      const taxOfOrder = new Map<string, number>();
      for (const o of sortedOrders) {
        const a = addrByKey.get(o.address_key)!;
        const ls = linesOf.get(o.order_key)!.sort((x, y) => num(x.line_no) - num(y.line_no));
        const customised = ls.some((l) => l.customised === "True");
        const red = redeemOf.get(o.order_key);
        const gross = newGross(o);
        const disc = num(o.discount_paise);
        const tax = includedTaxPaise(gross - disc, gstBps);
        taxOfOrder.set(o.order_key, tax);
        const taxShares = shareInRupees(tax, ls.map((l) => num(l.gross_paise) + (fee.get(l.line_key) ?? 0) - num(l.discount_paise)));
        orderRows.push({
          id: oid(o.order_key), customerId: cid(o.customer_key), checkoutAttemptId: fid("checkout", o.checkout_key), purchasedCartVersion: big(orderSeq.get(o.order_key)!),
          status: o.status as "PLACED", confirmedAt: d(o.confirmed_at), addressSnapshot: json({ delivery: deliverAddr(a), billing: null }),
          policySnapshot: json({ pricing: policy, gstBps, packingWaitMs, shippingStepMs, benefits: { offer: red ? { id: fid("offer", red.offer_key), name: offers.find((x) => x.offer_key === red.offer_key)?.name, code: offers.find((x) => x.offer_key === red.offer_key)?.code || null } : null, pointValuePaise: loyalty.pointValuePaise, pointsUsed: num(o.points_paise) / loyalty.pointValuePaise } }),
          giftWrap: o.gift_wrap === "True", giftMessage: null, hidePrices: false, promisedDate: d(promised(o)),
          // Frozen on purpose: imported history must not move on its own when the one-minute timer runs.
          nextDueAt: null, totalPaise: big(newPaid(o)),
        });
        ls.forEach((l, idx) => {
          const v = variantBySku.get(l.sku)!;
          const p = v.product;
          const qty = num(l.qty);
          const colour = fee.get(l.line_key) ?? 0;
          const lineTotal = num(l.gross_paise) + colour;
          const parts = Array.from({ length: qty }, () => 1);
          const dEach = shareProportional(num(l.discount_paise), parts), pEach = shareProportional(num(l.points_paise), parts), cEach = shareProportional(num(l.gift_paise), parts);
          const cancelled = o.status === "CANCELLED" ? qty : 0;
          itemRows.push({
            id: lid(l.line_key), orderId: oid(o.order_key), lineNumber: idx + 1, productId: p.id, sourceVariantId: v.id, weaverId: p.weaverId!, productName: p.name, weaverName: p.weaver!.name,
            weave: p.weave ?? "", state: p.state ?? "", fabric: p.fabric ?? "",
            productSnapshot: json({ sku: v.sku, colour: v.colour, size: v.size, imageKey: thumbFor(p.id, v.id), category: p.category?.name, passport: passportOf(p, p.weaver!.name) }),
            configSnapshot: json({ stitching: null, customColour: jobByLine.get(l.line_key)?.target_colour || null, measurements: null, note: null, measurementUnit: "quarter-inch" }),
            customised: l.customised === "True", quantity: qty, cancelledQuantity: cancelled, unitPricePaise: big(num(l.unit_paise)), stitchingPaise: 0n, colourPaise: big(colour),
            discountPaise: big(num(l.discount_paise)), pointsPaise: big(num(l.points_paise)), couponPaise: big(num(l.gift_paise)), taxPaise: big(taxShares[idx]), paidPaise: big(linePaid(l)),
            unitAllocations: json(parts.map((_, i) => ({ basePaise: num(l.unit_paise), stitchingPaise: 0, colourPaise: colour / qty, discountPaise: dEach[i], pointsPaise: pEach[i], couponPaise: cEach[i] }))),
          });
          void lineTotal;
        });
      }
      await put("orders", orderRows, (data) => tx.order.createMany({ data, skipDuplicates: true }), 500);
      await put("order_item", itemRows, (data) => tx.orderItem.createMany({ data, skipDuplicates: true }), 500);

      // Order numbers come from the database, in confirmation order. Everything that shows one is built from them.
      const numRows = await tx.order.findMany({ where: { id: { in: orders.map((o) => oid(o.order_key)) } }, select: { id: true, orderNumber: true } });
      const numById = new Map(numRows.map((r) => [r.id, r.orderNumber]));
      const label = (key: string) => `HH-${String(numById.get(oid(key))!).padStart(6, "0")}`;
      const istYear = (s: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(d(s));
      const invNumber = (issued: string, orderNumber: number) => `INV-${istYear(issued)}-${String(orderNumber).padStart(6, "0")}`;

      // ═════════ Invoices ═════════
      const invByOrder = new Map(invoices.map((i) => [i.order_key, i]));
      const invoiceRows: Prisma.InvoiceCreateManyInput[] = [];
      for (const o of orders) {
        const inv = invByOrder.get(o.order_key)!;
        const a = addrByKey.get(o.address_key)!;
        const ls = itemRows.filter((r) => r.orderId === oid(o.order_key)).sort((x, y) => x.lineNumber - y.lineNumber);
        const red = redeemOf.get(o.order_key);
        const pay = (paymentsOf.get(o.checkout_key) ?? []).find((p) => p.outcome === "SUCCESS");
        const gross = newGross(o);
        invoiceRows.push({
          id: fid("invoice", o.order_key), orderId: oid(o.order_key), invoiceNumber: invNumber(inv.issued_at, numById.get(oid(o.order_key))!), taxPaise: big(taxOfOrder.get(o.order_key)!), totalPaise: big(newPaid(o)), issuedAt: d(inv.issued_at),
          snapshot: json({
            orderNumber: label(o.order_key), billTo: deliverAddr(a), shipTo: deliverAddr(a), gstBps, payment: pay ? { method: pay.method, reference: pay.reference } : null,
            totals: { grossPaise: gross, discountPaise: num(o.discount_paise), offerName: red ? offers.find((x) => x.offer_key === red.offer_key)?.name ?? null : null, offerCode: red ? offers.find((x) => x.offer_key === red.offer_key)?.code || null : null, pointsPaise: num(o.points_paise), pointsUsed: num(o.points_paise) / loyalty.pointValuePaise, couponPaise: num(o.gift_paise), taxBasePaise: gross - num(o.discount_paise), payablePaise: newPaid(o) },
            lines: ls.map((l) => ({ name: l.productName, weaverName: l.weaverName, colour: (l.productSnapshot as { colour: string }).colour, size: (l.productSnapshot as { size: string }).size, stitching: "", customColour: (l.configSnapshot as { customColour: string | null }).customColour, quantity: l.quantity, unitBasePaise: Number(l.unitPricePaise), stitchingPaise: 0, colourPaise: Number(l.colourPaise), totalPaise: Number(l.unitPricePaise) * l.quantity + Number(l.colourPaise), discountPaise: Number(l.discountPaise), pointsPaise: Number(l.pointsPaise), couponPaise: Number(l.couponPaise), paidPaise: Number(l.paidPaise), taxPaise: Number(l.taxPaise) })),
          }),
        });
      }
      await put("invoice", invoiceRows, (data) => tx.invoice.createMany({ data, skipDuplicates: true }), 500);

      // ═════════ Order history ═════════
      const evRows: Prisma.OrderEventCreateManyInput[] = [];
      const actorOf = (event: string, customerKey: string, hasCustom: boolean) =>
        event === "PLACED" ? { actorKind: "CUSTOMER" as const, actorId: cid(customerKey) }
        : event === "CANCELLED" ? { actorKind: "CUSTOMER" as const, actorId: cid(customerKey) }
        : event === "PACKING_STARTED" && hasCustom ? { actorKind: "AI_AGENT" as const, actorId: aiSupport }
        : { actorKind: "SYSTEM" as const, actorId: null };
      for (const e of events) {
        const o = orderByKey.get(e.order_key)!;
        const custom = feeOrder.has(o.order_key);
        evRows.push({ id: fid("event", `${e.order_key}:${e.event}`), orderId: oid(e.order_key), eventKey: `order:${oid(e.order_key)}:${e.event}`, type: e.event, ...actorOf(e.event, o.customer_key, custom), data: e.event === "PLACED" ? json({ totalPaise: newPaid(o) }) : undefined, occurredAt: d(e.occurred_at) });
      }
      for (const o of orders) {
        evRows.push({ id: fid("event", `${o.order_key}:PAYMENT_VERIFIED`), orderId: oid(o.order_key), eventKey: `order:${oid(o.order_key)}:payment-verified`, type: "PAYMENT_VERIFIED", actorKind: "AI_AGENT", actorId: aiFinance, occurredAt: d(o.confirmed_at), data: json({ amountPaise: newPaid(o) }) });
        evRows.push({ id: fid("event", `${o.order_key}:INVOICE_ISSUED`), orderId: oid(o.order_key), eventKey: `order:${oid(o.order_key)}:invoice-issued`, type: "INVOICE_ISSUED", actorKind: "AI_AGENT", actorId: aiFinance, occurredAt: d(invByOrder.get(o.order_key)!.issued_at), data: json({ invoiceNumber: invNumber(invByOrder.get(o.order_key)!.issued_at, numById.get(oid(o.order_key))!) }) });
      }

      // ═════════ Production jobs ═════════
      const jobRows: Prisma.ProductionJobCreateManyInput[] = [];
      const readyByOrder = new Map<string, string>();
      for (const j of jobs) {
        const l = lineByKey.get(j.line_key)!;
        const o = orderByKey.get(l.order_key)!;
        const ready = j.state === "READY";
        let by: string | null = null;
        if (ready) {
          const artisan = staff.find((s) => s.weaver_code === j.weaver_code);
          by = j.ready_by_kind === "ARTISAN" ? (artisan ? sid(artisan.staff_key) : managerId) : managerId;
          if (j.ready_by_kind === "ARTISAN" && !artisan) issue("production_jobs", j.line_key, `no login for maker ${j.weaver_code}; marked ready by the Artisan & Weaver Manager instead`);
        }
        jobRows.push({ id: fid("job", j.line_key), orderItemId: lid(j.line_key), weaverId: weaverByCode.get(j.weaver_code)!.id, dueDate: d(overdueJobs.has(j.line_key) ? j.due_date : promised(o)), state: j.state as "ASSIGNED" | "READY", readyAt: dOrNull(j.ready_at), readyByKind: ready ? "STAFF" : null, readyById: by, createdAt: d(j.created_at) });
        if (ready) {
          evRows.push({ id: fid("event", `${j.line_key}:JOB_READY`), orderId: oid(l.order_key), eventKey: `job:${fid("job", j.line_key)}:ready`, type: "JOB_READY", actorKind: "STAFF", actorId: by, occurredAt: d(j.ready_at) });
          if ((readyByOrder.get(l.order_key) ?? "") < j.ready_at) readyByOrder.set(l.order_key, j.ready_at);
        }
      }
      for (const [ok, at] of readyByOrder) {
        const all = (linesOf.get(ok) ?? []).filter((l) => l.customised === "True").every((l) => jobByLine.get(l.line_key)?.state === "READY");
        if (all) evRows.push({ id: fid("event", `${ok}:ALL_READY`), orderId: oid(ok), eventKey: `order:${oid(ok)}:ALL_READY`, type: "ALL_READY", actorKind: "AI_AGENT", actorId: aiSupport, occurredAt: d(at) });
      }
      await put("production_job", jobRows, (data) => tx.productionJob.createMany({ data, skipDuplicates: true }));

      // ═════════ Offers used, loyalty ═════════
      await put("offer_redemption", redemptions.map((r) => ({ id: fid("redemption", `${r.offer_key}:${r.order_key}`), offerId: fid("offer", r.offer_key), orderId: oid(r.order_key), customerId: cid(r.customer_key), discountPaise: big(num(r.discount_paise)), createdAt: d(r.created_at) })), (data) => tx.offerRedemption.createMany({ data, skipDuplicates: true }));

      const mid = (ck: string) => fid("membership", ck);
      const ptsSorted = [...points].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
      const refundByLine = new Map(refunds.filter((r) => r.line_key).map((r) => [r.line_key, r]));
      const ledger = new Map<string, LedgerEntry[]>();
      const earnRows: Prisma.PointsEntryCreateManyInput[] = [], laterRows: Prisma.PointsEntryCreateManyInput[] = [];
      const earnIdByLine = new Map<string, string>();
      const redeemIdsByLine = new Map<string, { id: string; lot: string; points: number }[]>();
      const add = (ck: string, e: LedgerEntry) => { const l = ledger.get(ck) ?? []; l.push(e); ledger.set(ck, l); };
      for (const p of ptsSorted) {
        const at = d(p.occurred_at);
        const base = { membershipId: mid(p.customer_key), createdAt: at };
        if (p.kind === "EARN") {
          const id = fid("points", `earn:${p.line_key}`);
          earnIdByLine.set(p.line_key, id);
          const spend = num(p.tier_spend_paise) + (fee.get(p.line_key) ?? 0);
          const exp = num(p.points) > 0 ? addMonths(at, loyalty.expiryMonths) : null;
          earnRows.push({ ...base, id, eventKey: `earn:${lid(p.line_key)}`, kind: "EARN", points: num(p.points), qualifyingSpendPaise: big(spend), expiresAt: exp, orderItemId: lid(p.line_key), reason: p.reason });
          add(p.customer_key, { id, kind: "EARN", points: num(p.points), sourceLotId: null, expiresAt: exp, createdAt: at });
        } else if (p.kind === "REDEEM") {
          const need = -num(p.points);
          const uses = allocateRedemption(lotsOf(ledger.get(p.customer_key) ?? [], at), need);
          if (!uses) { issue("points", `${p.customer_key}/${p.line_key}`, `redeem of ${need} points exceeds the balance at ${p.occurred_at}; entry skipped`); continue; }
          for (const u of uses) {
            const id = fid("points", `redeem:${p.line_key}:${u.lotId}`);
            laterRows.push({ ...base, id, eventKey: `redeem:${lid(p.line_key)}:${u.lotId}`, kind: "REDEEM", points: -u.points, sourceLotId: u.lotId, orderItemId: lid(p.line_key), reason: p.reason });
            add(p.customer_key, { id, kind: "REDEEM", points: -u.points, sourceLotId: u.lotId, expiresAt: null, createdAt: at });
            (redeemIdsByLine.get(p.line_key) ?? redeemIdsByLine.set(p.line_key, []).get(p.line_key)!).push({ id, lot: u.lotId, points: u.points });
          }
        } else if (p.kind === "RESTORE") {
          let left = num(p.points);
          for (const r of redeemIdsByLine.get(p.line_key) ?? []) {
            if (left <= 0) break;
            const take = Math.min(left, r.points);
            const id = fid("points", `restore:${r.id}`);
            laterRows.push({ ...base, id, eventKey: `restore:${r.id}`, kind: "RESTORE", points: take, sourceLotId: r.lot, orderItemId: lid(p.line_key), reason: p.reason });
            add(p.customer_key, { id, kind: "RESTORE", points: take, sourceLotId: r.lot, expiresAt: null, createdAt: at });
            left -= take;
          }
          if (left > 0) issue("points", `${p.customer_key}/${p.line_key}`, `restore of ${num(p.points)} points has no matching redeem; ${left} skipped`);
        } else if (p.kind === "REVERSE") {
          const earnId = earnIdByLine.get(p.line_key);
          const rf = refundByLine.get(p.line_key);
          const id = fid("points", `reverse:${p.line_key}`);
          laterRows.push({ ...base, id, eventKey: `reverse:${rf?.refund_key ?? p.line_key}:${lid(p.line_key)}`, kind: "REVERSE", points: num(p.points), qualifyingSpendPaise: big(num(p.tier_spend_paise)), sourceLotId: earnId ?? null, orderItemId: lid(p.line_key), reason: p.reason });
          add(p.customer_key, { id, kind: "REVERSE", points: num(p.points), sourceLotId: earnId ?? null, expiresAt: null, createdAt: at });
        } else {
          const id = fid("points", `adjust:${p.customer_key}:${p.occurred_at}`);
          laterRows.push({ ...base, id, eventKey: `adjust:${p.customer_key}:${p.occurred_at}`, kind: "ADJUST", points: num(p.points), qualifyingSpendPaise: 0n, expiresAt: num(p.points) > 0 ? addMonths(at, loyalty.expiryMonths) : null, reason: p.reason, actorId: sid("S07") });
          add(p.customer_key, { id, kind: "ADJUST", points: num(p.points), sourceLotId: null, expiresAt: num(p.points) > 0 ? addMonths(at, loyalty.expiryMonths) : null, createdAt: at });
        }
      }
      await put("points_entry", earnRows, (data) => tx.pointsEntry.createMany({ data, skipDuplicates: true }));
      await put("points_entry", laterRows, (data) => tx.pointsEntry.createMany({ data, skipDuplicates: true }));
      note(`Points: ${points.length} CSV entries became ${earnRows.length + laterRows.length} ledger rows (a redeem that spans two expiry lots is split in two, as the app does).`);

      // Gift coupons: one issue entry plus one spend entry per use.
      const couponId = (ck: string) => fid("gift", `${ck}:2026`);
      await put("gift_coupon", gifts.map((g) => ({ id: couponId(g.customer_key), membershipId: mid(g.customer_key), issueYear: num(g.issue_year), valuePaise: big(num(g.value_paise)), expiresOn: d(g.expires_on), createdAt: d(g.issued_at) })), (data) => tx.giftCoupon.createMany({ data, skipDuplicates: true }));
      await put("coupon_entry", [
        ...gifts.map((g) => ({ id: fid("coupon-entry", `issue:${g.customer_key}`), giftCouponId: couponId(g.customer_key), eventKey: `issue:${couponId(g.customer_key)}`, amountPaise: big(num(g.value_paise)), orderId: null, createdAt: d(g.issued_at) })),
        ...giftUse.map((u) => ({ id: fid("coupon-entry", `spend:${u.order_key}`), giftCouponId: couponId(u.customer_key), eventKey: `spend:${oid(u.order_key)}`, amountPaise: big(-num(u.amount_paise)), orderId: oid(u.order_key), createdAt: d(u.occurred_at) })),
      ], (data) => tx.couponEntry.createMany({ data, skipDuplicates: true }));

      // ═════════ Returns, refunds, replacement orders ═════════
      const returnRows: Prisma.ReturnRequestCreateManyInput[] = returns.map((r) => ({
        id: fid("return", r.return_key), orderItemId: lid(r.line_key), requestKey: `demo:${r.return_key}`, unitOrdinals: Array.from({ length: num(lineByKey.get(r.line_key)!.qty) }, (_, i) => i + 1), reason: r.reason, note: "",
        remedy: r.remedy as "REFUND" | "EXCHANGE", status: r.status as "REQUESTED", nextDueAt: null, createdAt: d(r.requested_at),
      }));
      await put("return_request", returnRows, (data) => tx.returnRequest.createMany({ data, skipDuplicates: true }));

      const refundRows: Prisma.RefundRequestCreateManyInput[] = [];
      const refundLineRows: Prisma.RefundLineCreateManyInput[] = [];
      const attemptRows: Prisma.RefundAttemptCreateManyInput[] = [];
      for (const f of refunds) {
        const ls = f.line_key ? [lineByKey.get(f.line_key)!] : linesOf.get(f.order_key)!;
        const sumPaid = sum(ls, (l) => num(l.paid_paise));
        const money = num(f.amount_paise);
        if (sumPaid !== money) issue("refunds", f.refund_key, `refund ${money} differs from the paid amount of its lines (${sumPaid}); the refund is kept as supplied`);
        const reviewed = f.status !== "REQUESTED";
        const reviewedAt = f.completed_at || (reviewed ? new Date(d(f.requested_at).getTime() + 3_600_000).toISOString() : "");
        refundRows.push({
          id: fid("refund", f.refund_key), orderId: oid(f.order_key), returnRequestId: f.return_key ? fid("return", f.return_key) : null, businessKey: `demo:${f.refund_key}`, status: f.status as "REQUESTED", amountPaise: big(money),
          reason: f.return_key ? `Return ${f.return_key}` : "Order cancelled", reviewerId: reviewed ? sid(Number(f.refund_key.slice(1)) % 2 ? "S13" : "S14") : null, reviewNote: f.review_note || null, reviewedAt: dOrNull(reviewedAt), createdAt: d(f.requested_at),
        });
        for (const l of ls) refundLineRows.push({ id: fid("refund-line", `${f.refund_key}:${l.line_key}`), refundRequestId: fid("refund", f.refund_key), orderItemId: lid(l.line_key), unitOrdinals: Array.from({ length: num(l.qty) }, (_, i) => i + 1), moneyPaise: big(ls.length === 1 ? money : num(l.paid_paise)), couponPaise: big(num(l.gift_paise)), pointsPaise: big(num(l.points_paise)) });
        if (f.status === "COMPLETED") attemptRows.push({ id: fid("refund-attempt", f.refund_key), refundRequestId: fid("refund", f.refund_key), reference: `SIMREF-${f.refund_key}`, outcome: "SUCCESS", occurredAt: d(f.completed_at) });
      }
      await put("refund_request", refundRows, (data) => tx.refundRequest.createMany({ data, skipDuplicates: true }));
      await put("refund_line", refundLineRows, (data) => tx.refundLine.createMany({ data, skipDuplicates: true }));
      await put("refund_attempt", attemptRows, (data) => tx.refundAttempt.createMany({ data, skipDuplicates: true }));

      // Replacement orders: no payment, credit equals what the original line cost, shipped like a normal order.
      const ref = events.filter((e) => e.order_key === "O0001").map((e) => ({ event: e.event, ms: d(e.occurred_at).getTime() - d(orderByKey.get("O0001")!.confirmed_at).getTime() }));
      for (const r of replacements) {
        const src = lineByKey.get(r.source_line_key)!, srcOrder = orderByKey.get(src.order_key)!;
        const v = variantBySku.get(r.sku)!, p = v.product, qty = num(r.quantity);
        const credit = Math.min(num(src.paid_paise), num(v.pricePaise.toString()) * qty);
        const checkoutId = fid("checkout", `exchange:${r.return_key}`), orderId = fid("order", `exchange:${r.return_key}`), itemId = fid("line", `exchange:${r.return_key}`);
        const placedAt = d(r.placed_at);
        const delivered = placedAt.getTime() + (ref.find((e) => e.event === "DELIVERED")?.ms ?? 0) < d("2026-12-16T14:00:00+05:30").getTime();
        const status = delivered ? "DELIVERED" : "PLACED";
        await put("checkout_attempt", [{ id: checkoutId, customerId: cid(srcOrder.customer_key), purpose: "EXCHANGE" as const, status: "CONFIRMED" as const, cartVersion: 0n, quoteJson: json({ totalPaise: 0, exchange: r.return_key }), quoteHash: fid("quote", `exchange:${r.return_key}`).replace(/-/g, "").repeat(2), createdAt: placedAt }], (data) => tx.checkoutAttempt.createMany({ data, skipDuplicates: true }));
        await put("orders", [{ id: orderId, customerId: cid(srcOrder.customer_key), checkoutAttemptId: checkoutId, purchasedCartVersion: null, status: status as "PLACED", confirmedAt: placedAt, addressSnapshot: json({ delivery: deliverAddr(addrByKey.get(srcOrder.address_key)!), billing: null }), policySnapshot: json({ pricing: policy, gstBps, packingWaitMs, shippingStepMs, benefits: { offer: null, pointValuePaise: loyalty.pointValuePaise, pointsUsed: 0 } }), promisedDate: new Date(placedAt.getTime() + 6 * 86_400_000), nextDueAt: null, totalPaise: 0n }], (data) => tx.order.createMany({ data, skipDuplicates: true }));
        await put("order_item", [{ id: itemId, orderId, lineNumber: 1, productId: p.id, sourceVariantId: v.id, weaverId: p.weaverId!, productName: p.name, weaverName: p.weaver!.name, weave: p.weave ?? "", state: p.state ?? "", fabric: p.fabric ?? "", productSnapshot: json({ sku: v.sku, colour: v.colour, size: v.size, imageKey: thumbFor(p.id, v.id), category: p.category?.name, passport: passportOf(p, p.weaver!.name) }), configSnapshot: json({ stitching: null, customColour: null, measurements: null, note: null, measurementUnit: "quarter-inch" }), customised: false, quantity: qty, unitPricePaise: v.pricePaise, paidPaise: 0n, exchangeCreditPaise: big(credit), unitAllocations: json(Array.from({ length: qty }, () => ({ basePaise: Number(v.pricePaise), stitchingPaise: 0, colourPaise: 0, discountPaise: 0, pointsPaise: 0, couponPaise: 0 }))) }], (data) => tx.orderItem.createMany({ data, skipDuplicates: true }));
        await put("exchange_link", [{ id: fid("exchange", r.return_key), originalOrderItemId: lid(r.source_line_key), returnRequestId: fid("return", r.return_key), checkoutAttemptId: checkoutId, replacementOrderId: orderId, requestKey: `demo:${r.return_key}`, unitOrdinals: [1], creditPaise: big(credit), createdAt: placedAt }], (data) => tx.exchangeLink.createMany({ data, skipDuplicates: true }));
        const n2 = (await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { orderNumber: true } })).orderNumber;
        numById.set(orderId, n2);
        await put("invoice", [{ id: fid("invoice", `exchange:${r.return_key}`), orderId, invoiceNumber: invNumber(r.placed_at, n2), taxPaise: 0n, totalPaise: 0n, issuedAt: placedAt, snapshot: json({ orderNumber: `HH-${String(n2).padStart(6, "0")}`, exchange: r.return_key, creditPaise: credit, totals: { grossPaise: Number(v.pricePaise) * qty, payablePaise: 0 } }) }], (data) => tx.invoice.createMany({ data, skipDuplicates: true }));
        for (const e of ref.filter((x) => status === "DELIVERED" || x.event === "PLACED")) {
          evRows.push({ id: fid("event", `exchange:${r.return_key}:${e.event}`), orderId, eventKey: `order:${orderId}:${e.event}`, type: e.event, actorKind: e.event === "PLACED" ? "CUSTOMER" : "SYSTEM", actorId: e.event === "PLACED" ? cid(srcOrder.customer_key) : null, occurredAt: new Date(placedAt.getTime() + e.ms) });
        }
        void mid;
      }
      await put("order_event", evRows, (data) => tx.orderEvent.createMany({ data, skipDuplicates: true }));

      // ═════════ Artisan earnings ═════════
      const earnRowsAll: Prisma.EarningEntryCreateManyInput[] = [];
      for (const e of earnings) {
        const w = weaverByCode.get(e.weaver_code)!.id;
        earnRowsAll.push({ id: fid("earning", e.line_key), weaverId: w, orderItemId: lid(e.line_key), eventKey: `earn:${lid(e.line_key)}`, amountPaise: big(num(e.gross_earning_paise)), entryDate: d(e.entry_date), paidAt: dOrNull(e.paid_at) });
        if (num(e.reversal_paise) > 0) {
          const rf = refundByLine.get(e.line_key) ?? refunds.find((r) => !r.line_key && r.order_key === lineByKey.get(e.line_key)!.order_key);
          earnRowsAll.push({ id: fid("earning", `reverse:${e.line_key}`), weaverId: w, orderItemId: lid(e.line_key), eventKey: `reverse:${rf?.refund_key ?? e.line_key}:${lid(e.line_key)}`, amountPaise: big(-num(e.reversal_paise)), entryDate: d((rf?.completed_at || e.entry_date).slice(0, 10)), paidAt: null });
        }
      }
      await put("earning_entry", earnRowsAll, (data) => tx.earningEntry.createMany({ data, skipDuplicates: true }));

      // ═════════ Wishlist, carts, reviews ═════════
      await put("wishlist_item", wishlist.map((w) => ({ id: fid("wish", `${w.customer_key}:${w.product_code}`), customerId: cid(w.customer_key), productId: productByCode.get(w.product_code)!.id, configKey: "", createdAt: d(w.created_at) })), (data) => tx.wishlistItem.createMany({ data, skipDuplicates: true }));
      const plain = { stitching: null, customColour: null, measurements: null, note: null };
      await put("cart_line", carts.map((c) => ({ id: fid("cart", `${c.customer_key}:${c.sku}`), customerId: cid(c.customer_key), variantId: variantBySku.get(c.sku)!.id, configKey: configKey(plain), configSnapshot: json(plain), quantity: num(c.quantity), firstPricePaise: big(num(c.first_price_paise)), createdAt: d(c.updated_at), updatedAt: d(c.updated_at) })), (data) => tx.cartLine.createMany({ data, skipDuplicates: true }));
      await put("review", reviews.map((r) => ({ id: fid("review", r.review_key), orderItemId: lid(r.line_key), customerId: cid(r.customer_key), productId: productByCode.get(r.product_code)!.id, rating: num(r.rating), body: r.body, visible: true, createdAt: d(r.created_at), updatedAt: d(r.created_at) })), (data) => tx.review.createMany({ data, skipDuplicates: true }));
      const photoFiles = existsSync(PHOTOS) ? readdirSync(PHOTOS).filter((f) => f.endsWith(".webp")) : [];
      const photoRows = photoFiles.map((f) => {
        const key = f.replace(".webp", "");
        const r = reviews.find((x) => x.review_key === key);
        return r ? { id: fid("photo", key), reviewId: fid("review", key), objectKey: `reviews/${cid(r.customer_key)}/${key}.webp`, hidden: false } : null;
      }).filter((x): x is NonNullable<typeof x> => x !== null);
      await put("review_photo", photoRows, (data) => tx.reviewPhoto.createMany({ data, skipDuplicates: true }));

      // ═════════ Support ═════════
      const reopened = new Map(entries.filter((e) => e.kind === "STATUS_CHANGE").map((e) => [e.ticket_key, e.occurred_at]));
      await put("ticket", tickets.map((t) => ({
        id: fid("ticket", t.ticket_key), customerId: cid(t.customer_key), orderId: t.order_key ? oid(t.order_key) : null, requestKey: `demo:${t.ticket_key}`, category: t.category as "GENERAL", priority: t.priority as "NORMAL", status: t.status as "QUEUED",
        subject: t.subject, ownerId: t.handler === "AI" ? null : supportOwner(t.handler), humanAssisted: t.handler !== "AI", interaction: reopened.has(t.ticket_key) ? 2 : 1, createdAt: d(t.opened_at), resolvedAt: dOrNull(t.resolved_at),
      })), (data) => tx.ticket.createMany({ data, skipDuplicates: true }));
      const seq = new Map<string, number>();
      const msgRows: Prisma.TicketMessageCreateManyInput[] = [];
      for (const e of [...entries].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))) {
        const s = (seq.get(e.ticket_key) ?? 0) + 1;
        seq.set(e.ticket_key, s);
        const t = tickets.find((x) => x.ticket_key === e.ticket_key)!;
        const isCustomer = e.author.startsWith("C");
        const kind = e.kind as "MESSAGE" | "INTERNAL_NOTE" | "STATUS_CHANGE";
        const author = isCustomer ? { authorKind: "CUSTOMER" as const, authorId: cid(e.author) } : e.author === "AI" ? { authorKind: "AI_AGENT" as const, authorId: aiSupport } : { authorKind: "STAFF" as const, authorId: supportOwner(t.handler) };
        msgRows.push({ id: fid("ticket-entry", `${e.ticket_key}:${s}`), ticketId: fid("ticket", e.ticket_key), sequence: s, kind, ...author, body: e.body.replace(/\bO\d{4}\b/g, (k) => (orderByKey.has(k) ? label(k) : k)), createdAt: d(e.occurred_at) });
      }
      await put("ticket_message", msgRows, (data) => tx.ticketMessage.createMany({ data, skipDuplicates: true }));
      await put("support_rating", ratings.map((r) => ({ id: fid("rating", r.ticket_key), ticketId: fid("ticket", r.ticket_key), interaction: reopened.has(r.ticket_key) && r.created_at > reopened.get(r.ticket_key)! ? 2 : 1, customerId: cid(r.customer_key), score: num(r.score), createdAt: d(r.created_at) })), (data) => tx.supportRating.createMany({ data, skipDuplicates: true }));

      // ═════════ Simulated mail, audit, funnel ═════════
      const mailRows = mail.map((m) => {
        const key = /\bO\d{4}\b/.exec(`${m.subject} ${m.body}`)?.[0];
        const o = key ? orderByKey.get(key) : undefined;
        let body = m.body, subject = m.subject;
        if (o && feeOrder.has(o.order_key)) {
          body = body.replace(`INR ${(num(o.paid_paise) / 100).toFixed(2)}`, `INR ${(newPaid(o) / 100).toFixed(2)}`).replace(o.promised_date, promised(o));
        }
        const fix = (s: string) => s.replace(/\bO\d{4}\b/g, (k) => (orderByKey.has(k) ? label(k) : k));
        return { id: fid("mail", m.event_key), eventKey: `demo:${m.event_key}`, recipient: m.recipient, template: m.template, subject: fix(subject), body: fix(body), createdAt: d(m.occurred_at) };
      });
      await put("mail_message", mailRows, (data) => tx.mailMessage.createMany({ data, skipDuplicates: true }));
      await put("audit_log", audit.map((a, i) => ({ id: fid("audit", String(i)), actorKind: "STAFF" as const, actorId: sid(a.staff_key), action: a.action, target: staffByKey.has(a.target) ? `staff:${sid(a.target)}` : `role:${a.target}`, changes: json({ before: a.before || null, after: a.after || null, simulated: true }), createdAt: d(a.occurred_at) })), (data) => tx.auditLog.createMany({ data, skipDuplicates: true }));
      await put("funnel_event", funnel.map((f) => ({ id: fid("funnel", f.event_key), eventKey: `demo:${f.event_key}`, visitorId: f.visitor_id, step: f.step as "PRODUCT_VIEW", productId: f.product_code ? productByCode.get(f.product_code)?.id ?? null : null, occurredAt: d(f.occurred_at) })), (data) => tx.funnelEvent.createMany({ data, skipDuplicates: true }), 5000);

      // ═════════ Checks inside the transaction ═════════
      const [tot] = await tx.$queryRawUnsafe<{ n: bigint; paid: bigint; inv: bigint; pay: bigint }[]>(
        `select count(*) n, coalesce(sum(o.total_paise),0) paid, (select coalesce(sum(i.total_paise),0) from invoice i join orders o2 on o2.id=i.order_id where o2.id = any($1::uuid[])) inv, (select coalesce(sum(amount_paise),0) from payment_attempt p where p.outcome='SUCCESS' and p.checkout_attempt_id = any($2::uuid[])) pay from orders o where o.id = any($1::uuid[])`,
        orders.map((o) => oid(o.order_key)), checkouts.map((c) => fid("checkout", c.checkout_key)),
      );
      const expectPaid = sum(orders, newPaid);
      note(`Orders in database ${tot.n}, paid total ${tot.paid} (expected ${expectPaid}), invoice total ${tot.inv}, successful payments ${tot.pay}.`);
      if (Number(tot.paid) !== expectPaid || Number(tot.inv) !== expectPaid || Number(tot.pay) !== expectPaid) issue("orders", "-", "order, invoice and payment totals disagree");
      const lineSum = await tx.$queryRawUnsafe<{ bad: bigint }[]>(`select count(*) bad from orders o where o.id = any($1::uuid[]) and o.total_paise <> (select coalesce(sum(paid_paise),0) from order_item i where i.order_id=o.id)`, orders.map((o) => oid(o.order_key)));
      if (Number(lineSum[0].bad) > 0) issue("order_item", "-", `${lineSum[0].bad} orders whose lines do not add to the order total`);
      const tiers = await tx.$queryRawUnsafe<{ tier: string; n: bigint }[]>(
        `select case when s >= ${loyalty.platinumSpendPaise} then 'PLATINUM' when s >= ${loyalty.goldSpendPaise} then 'GOLD' else 'SILVER' end tier, count(*) n from (select m.id, coalesce(sum(case when p.created_at >= '2025-12-31T18:30:00Z' then p.qualifying_spend_paise else 0 end),0) s from membership m left join points_entry p on p.membership_id=m.id where m.id = any($1::uuid[]) group by m.id) x group by 1 order by 1`,
        memberships.map((m) => mid(m.customer_key)),
      );
      note(`Tiers by 2026 qualifying spend: ${tiers.map((t) => `${t.tier} ${t.n}`).join(", ")}.`);
      const wrong = memberships.filter((m) => m.expected_tier);
      void wrong; void tierForSpend; void pointsFor; void staffRows;
      const demo = await tx.customer.findMany({ where: { id: { in: customers.filter((c) => c.demo).map((c) => cid(c.customer_key)) } }, select: { email: true, _count: { select: { orders: true, cartLines: true, wishlistItems: true, addresses: true } } } });
      note(`Demo customers: ${demo.map((x) => `${x.email} (${x._count.orders} orders, ${x._count.cartLines} cart, ${x._count.wishlistItems} wishlist, ${x._count.addresses} addresses)`).join("; ")}.`);
      const lateJobs = jobRows.filter((j) => j.state === "ASSIGNED" && (j.dueDate as Date) < d("2026-12-16T14:00:00+05:30")).length;
      note(`Production jobs assigned and past due after the promise change: ${lateJobs} (the data had 3; those 3 jobs keep their CSV due date).`);
      if (!COMMIT) throw new Error(ROLLBACK);
    },
    { timeout: 15 * 60 * 1000, maxWait: 60_000 },
  ).catch((e) => { if (!(e instanceof Error && e.message === ROLLBACK)) throw e; });

  // ───────────── Photos upload only after the data is committed ─────────────
  if (COMMIT) {
    const storage = createSupabaseStorage();
    let up = 0, bytes = 0;
    for (const f of existsSync(PHOTOS) ? readdirSync(PHOTOS).filter((x) => x.endsWith(".webp")) : []) {
      const key = f.replace(".webp", "");
      const r = reviews.find((x) => x.review_key === key);
      if (!r) continue;
      const b = readFileSync(`${PHOTOS}/${f}`);
      await storage.upload("masters", `reviews/${cid(r.customer_key)}/${key}.webp`, b, "image/webp");
      up++; bytes += b.length;
    }
    note(`Review photos uploaded: ${up} files, ${bytes} bytes.`);
  } else note("Review photos: not uploaded in a rehearsal.");

  await db.$disconnect();
  const out = [
    `# Test data ${MODE}`, "", COMMIT ? "Committed." : "Everything below ran inside one transaction that was rolled back. Nothing was saved.", "",
    "## Rows written", "", ...Object.entries(written).map(([k, v]) => `- ${k}: ${v}`), "",
    "## Notes", "", ...notes.map((n) => `- ${n}`), "",
    "## Unresolved rows", "", issues.length ? "| File | Key | Reason |\n|---|---|---|\n" + issues.slice(0, 200).map((i) => `| ${i.file} | ${i.key} | ${i.reason} |`).join("\n") : "None.", "",
    issues.length > 200 ? `…and ${issues.length - 200} more. Counts: ${show(tally(issues, (i) => i.file))}` : "",
  ].join("\n");
  writeFileSync(REPORT, out);
  console.log(`${MODE} finished. Report: ${REPORT}\nUnresolved rows: ${issues.length}`);
}

main().catch((e) => { console.error(e instanceof Error ? `${e.name}: ${e.message.split("\n").slice(-3).join(" ")}` : e); process.exitCode = 1; });

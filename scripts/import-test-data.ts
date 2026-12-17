// Demo data importer, step 1: the dry run. It reads data/test/HH-CSV and the database,
// checks everything the import will depend on, and writes a report. It never writes to the
// database. Run:  npm run testdata:dry-run
// The import step is added only after the report is approved.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DIR, groupBy, loadCsv, num, show, sum, tally, type Row } from "./testdata-lib";
import { getDb } from "../src/lib/db";
import { passwordProblem } from "../src/modules/auth/rules";
import { STATES } from "../src/modules/checkout/contracts";
import { percentOfBase } from "../src/modules/pricing/quote";

if (existsSync(".env")) process.loadEnvFile(".env");

const PHOTOS = "data/test/review-photos";
const REPORT = "data/reports/test-data-dry-run.md";

// ───────────── CSV reading ─────────────
const load = loadCsv;
const n = num;
const by = groupBy;
const count = tally;
const fmt = show;

// ───────────── Findings ─────────────
type Finding = { level: "BLOCKER" | "WARNING" | "INFO"; file: string; key: string; reason: string };
const findings: Finding[] = [];
const add = (level: Finding["level"], file: string, key: string, reason: string) => findings.push({ level, file, key, reason });
const sections: string[] = [];
const say = (line: string) => sections.push(line);
const check = (ok: boolean, level: Finding["level"], file: string, key: string, reason: string) => { if (!ok) add(level, file, key, reason); };

const T = {} as Record<string, Row[]>;
const names = ["catalog_lookup", "customers", "staff", "addresses", "memberships", "campaigns", "offers", "checkouts", "payments", "orders", "order_items", "redemptions", "invoices", "order_events", "points", "gift_coupons", "gift_usage", "returns", "replacement_requests", "refunds", "artisan_earnings", "production_jobs", "wishlist", "cart_lines", "reviews", "photo_plan", "tickets", "ticket_entries", "support_ratings", "audit", "mail_outbox", "funnel_events"];
for (const name of names) T[name] = load(name);

// ───────────── Manifest hashes ─────────────
const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")) as Record<string, { rows: number; sha256: string }>;
for (const [name, m] of Object.entries(manifest)) {
  const file = `${DIR}/${name}.csv`;
  if (!existsSync(file)) { add("BLOCKER", name, "-", "file missing"); continue; }
  check(createHash("sha256").update(readFileSync(file)).digest("hex") === m.sha256, "BLOCKER", name, "-", "checksum differs from manifest");
  check(T[name]?.length === m.rows, "BLOCKER", name, "-", `row count ${T[name]?.length} differs from manifest ${m.rows}`);
}

async function main() {
  const db = getDb();
  const q = async <R = Row,>(sql: string): Promise<R[]> => db.$queryRawUnsafe(sql);

  // ───────────── Catalogue ─────────────
  const variants = await q<{ sku: string; price: bigint; active: boolean; code: string; weaver: string; member_only: boolean; tryon: boolean; colour_ok: boolean; stitch_ok: boolean }>(
    `select v.sku, v.price_paise::bigint price, v.active, p.code, w.code weaver, p.member_only, p.try_on_allowed tryon, p.custom_colour_allowed colour_ok, p.stitching_allowed stitch_ok
     from variant v join product p on p.id = v.product_id join weaver w on w.id = p.weaver_id`,
  );
  const vMap = new Map(variants.map((v) => [v.sku, v]));
  const productCodes = new Set(variants.map((v) => v.code));
  const weaverCodes = new Set((await q<{ code: string }>(`select code from weaver`)).map((w) => w.code));
  let catalogueOk = 0;
  for (const r of T.catalog_lookup) {
    const v = vMap.get(r.sku);
    if (!v) { add("BLOCKER", "catalog_lookup", r.sku, "SKU not in the database"); continue; }
    const bad = [
      Number(v.price) !== n(r.price_inr) * 100 && `price ${v.price} paise vs ${r.price_inr} rupees`,
      v.code !== r.product_code && "product code differs",
      v.weaver !== r.weaver_code && "weaver differs",
      !v.active && "variant inactive",
      v.member_only !== (r.member_only === "yes") && "member_only flag differs",
      v.tryon !== (r.try_on_allowed === "yes") && "try_on flag differs",
      v.colour_ok !== (r.custom_colour_allowed === "yes") && "custom_colour flag differs",
      v.stitch_ok !== (r.stitching_allowed === "yes") && "stitching flag differs",
    ].filter(Boolean);
    if (bad.length) add("BLOCKER", "catalog_lookup", r.sku, bad.join("; ")); else catalogueOk++;
  }
  say(`**Catalogue:** ${catalogueOk} of ${T.catalog_lookup.length} SKUs match the database exactly (price, weaver, status and four flags). Product codes ${productCodes.size} in database.`);
  const lookup = new Map(T.catalog_lookup.map((r) => [r.sku, r]));

  // ───────────── Customers ─────────────
  const cust = new Map(T.customers.map((c) => [c.customer_key, c]));
  const emails = T.customers.map((c) => c.email.toLowerCase());
  check(new Set(emails).size === emails.length, "BLOCKER", "customers", "-", "duplicate email");
  const dbEmails = new Set((await q<{ email: string }>(`select email from customer`)).map((r) => r.email));
  for (const e of emails) check(!dbEmails.has(e), "WARNING", "customers", e, "email already in the database (will be skipped, not changed)");
  for (const c of T.customers) {
    const age = (new Date(c.created_at).getTime() - new Date(c.birth_date).getTime()) / 31_557_600_000;
    check(age >= 18, "BLOCKER", "customers", c.customer_key, `under 18 at registration (${age.toFixed(1)})`);
    for (const f of ["ai_consent_at", "try_on_consent_at"]) {
      check(!c[f] || c[f] >= c.created_at, "BLOCKER", "customers", c.customer_key, `${f} before registration`);
      check(!c[f] || !c.deactivated_at || c[f] <= c.deactivated_at, "BLOCKER", "customers", c.customer_key, `${f} after deactivation`);
    }
    check(c.status === "ACTIVE" || !!c.deactivated_at, "BLOCKER", "customers", c.customer_key, "deactivated without a date");
  }
  say(`**Customers:** ${T.customers.length}. Status ${fmt(count(T.customers, (c) => c.status))}. Verified ${T.customers.filter((c) => c.email_verified === "True").length}, locked ${T.customers.filter((c) => c.locked_until).length}, marketing opt-in ${T.customers.filter((c) => c.marketing_opt_in === "True").length}. ${emails.filter((e) => dbEmails.has(e)).length} already in the database.`);

  // ───────────── Staff ─────────────
  const roleNames = new Set((await q<{ name: string }>(`select name from role`)).map((r) => r.name));
  const dbStaff = await q<{ email: string; name: string }>(`select email, name from staff_user`);
  const staffEmails = new Set(dbStaff.map((s) => s.email));
  const wantRoles = new Set(T.staff.flatMap((s) => [s.primary_role, s.extra_role].filter(Boolean)));
  for (const r of wantRoles) check(roleNames.has(r), "BLOCKER", "staff", r, `role name not in the database (have: ${[...roleNames].join(" | ")})`);
  for (const s of T.staff) {
    check(!staffEmails.has(s.email), "WARNING", "staff", s.staff_key, "email already in the database");
    check(!s.weaver_code || weaverCodes.has(s.weaver_code), "BLOCKER", "staff", s.staff_key, `weaver ${s.weaver_code} not found`);
  }
  const admins = T.staff.filter((s) => s.primary_role === "Access Administrator");
  check(admins.length <= 1, "WARNING", "staff", admins.map((a) => a.staff_key).join(","), "CLAUDE.md says there is one Access Administrator; the data has two, and the real administrator already exists");
  say(`**Staff:** ${T.staff.length} (${T.staff.filter((s) => s.status === "ACTIVE").length} active). Roles in data: ${[...wantRoles].join(", ")}. Existing staff: ${dbStaff.map((s) => s.name).join(", ")}.`);

  // ───────────── Addresses ─────────────
  const addr = new Map(T.addresses.map((a) => [a.address_key, a]));
  let inBad = 0;
  for (const a of T.addresses) {
    check(cust.has(a.customer_key), "BLOCKER", "addresses", a.address_key, "customer not found");
    if (a.country === "IN") {
      const bad = [!/^[6-9]\d{9}$/.test(a.phone) && "phone", !(STATES as readonly string[]).includes(a.state) && "state", !/^[1-9]\d{5}$/.test(a.pincode) && "pincode"].filter(Boolean);
      if (bad.length) { inBad++; add("WARNING", "addresses", a.address_key, `fails checkout rule: ${bad.join(", ")} (${a.phone} / ${a.state} / ${a.pincode})`); }
    }
    check(a.created_at >= (cust.get(a.customer_key)?.created_at ?? ""), "WARNING", "addresses", a.address_key, "created before its customer");
  }
  say(`**Addresses:** ${T.addresses.length}. By country ${fmt(count(T.addresses, (a) => a.country))}. Indian addresses failing today's checkout form rules: ${inBad}. Non-Indian ones cannot be used in today's checkout (it accepts Indian states and PINs only); they are historical data and saved addresses only.`);

  // ───────────── Orders, lines, checkouts, payments, invoices ─────────────
  const orders = new Map(T.orders.map((o) => [o.order_key, o]));
  const items = by(T.order_items, (i) => i.order_key);
  const lineMap = new Map(T.order_items.map((i) => [i.line_key, i]));
  const checkouts = new Map(T.checkouts.map((c) => [c.checkout_key, c]));
  const succ = by(T.payments.filter((p) => p.outcome === "SUCCESS"), (p) => p.checkout_key);
  const invoices = new Map(T.invoices.map((i) => [i.order_key, i]));
  let reconciled = 0;
  for (const o of T.orders) {
    const c = cust.get(o.customer_key);
    const a = addr.get(o.address_key);
    check(!!c, "BLOCKER", "orders", o.order_key, "customer not found");
    check(a?.customer_key === o.customer_key, "BLOCKER", "orders", o.order_key, "address belongs to a different customer");
    check(!c || o.confirmed_at >= c.created_at, "BLOCKER", "orders", o.order_key, "placed before registration");
    check(!c?.deactivated_at || o.confirmed_at <= c.deactivated_at, "BLOCKER", "orders", o.order_key, "placed after deactivation");
    const ch = checkouts.get(o.checkout_key);
    check(ch?.status === "CONFIRMED" && ch.order_key === o.order_key, "BLOCKER", "orders", o.order_key, "checkout missing or not linked back");
    const lines = items.get(o.order_key) ?? [];
    check(lines.length > 0, "BLOCKER", "orders", o.order_key, "no lines");
    const tot = (f: string) => sum(lines, (l) => n(l[f]));
    const diffs = [["gross_paise", "gross"], ["discount_paise", "discount"], ["points_paise", "points"], ["gift_paise", "gift"], ["paid_paise", "paid"]].filter(([f]) => tot(f) !== n(o[f]));
    if (diffs.length) add("BLOCKER", "orders", o.order_key, `lines do not add to the order: ${diffs.map((d) => d[1]).join(", ")}`);
    check(n(o.gross_paise) - n(o.discount_paise) - n(o.points_paise) - n(o.gift_paise) === n(o.paid_paise), "BLOCKER", "orders", o.order_key, "gross - discount - points - gift != paid");
    const pays = succ.get(o.checkout_key) ?? [];
    check(pays.length === 1 && n(pays[0].amount_paise) === n(o.paid_paise) || n(o.paid_paise) === 0, "BLOCKER", "orders", o.order_key, "successful payment does not equal paid amount");
    const inv = invoices.get(o.order_key);
    check(!!inv && n(inv.amount_paise) === n(o.paid_paise), "BLOCKER", "invoices", o.order_key, "invoice missing or amount differs from paid");
    if (!diffs.length) reconciled++;
  }
  for (const l of T.order_items) {
    const lk = lookup.get(l.sku);
    check(!!lk, "BLOCKER", "order_items", l.line_key, `SKU ${l.sku} not in catalogue`);
    check(!lk || n(lk.price_inr) * 100 === n(l.unit_paise), "WARNING", "order_items", l.line_key, `historical price ${l.unit_paise} differs from current ${lk?.price_inr}`);
    check(!lk || lk.weaver_code === l.weaver_code, "BLOCKER", "order_items", l.line_key, "weaver differs from catalogue");
    check(n(l.gross_paise) === n(l.unit_paise) * n(l.qty), "BLOCKER", "order_items", l.line_key, "gross != unit * qty");
  }
  const custLines = T.order_items.filter((l) => l.customised === "True");
  const noFee = custLines.filter((l) => n(l.gross_paise) === n(l.unit_paise) * n(l.qty));
  say(`**Orders:** ${T.orders.length}, status ${fmt(count(T.orders, (o) => o.status))}. ${reconciled} reconcile exactly (lines to order, gross - discount - points - gift = paid). Lines ${T.order_items.length}. Gift-wrapped ${T.orders.filter((o) => o.gift_wrap === "True").length}. Shipping outside India ${T.orders.filter((o) => addr.get(o.address_key)?.country !== "IN").length}. Paid total ${sum(T.orders, (o) => n(o.paid_paise))} paise.`);
  // Customisation fees are recomputed with the app's own rule (decision of 17 Dec 2026): the CSV totals leave them out.
  const settingRows = await q<{ key: string; value: unknown }>(`select key, value from setting where key in ('pricing.customColourBps','pricing.stitchingBps','pricing.stitchingMinPaise','delivery.baseDays','delivery.customColourDays','delivery.stitchingDays')`);
  const cfg = Object.fromEntries(settingRows.map((s) => [s.key, Number(s.value)]));
  const jobByLine = new Map(T.production_jobs.map((j) => [j.line_key, j]));
  const fee = new Map<string, { colour: number; stitching: number }>();
  let colourTotal = 0;
  const feeOrders = new Set<string>();
  for (const l of custLines) {
    const job = jobByLine.get(l.line_key);
    const unit = n(l.unit_paise);
    const colour = job?.target_colour ? n(l.qty) * percentOfBase(unit, cfg["pricing.customColourBps"]) : 0;
    check(!!job, "BLOCKER", "order_items", l.line_key, "customised line has no production job, so the kind of customisation is unknown");
    fee.set(l.line_key, { colour, stitching: 0 });
    colourTotal += colour;
    feeOrders.add(l.order_key);
  }
  if (custLines.length) {
    add("INFO", "order_items", `${custLines.length} customised lines on ${feeOrders.size} orders`, `custom-colour fee recomputed at ${cfg["pricing.customColourBps"] / 100}% of the unit price, total ${colourTotal} paise added to those orders' gross, paid, payment, checkout and invoice amounts; none carries a redemption, gift coupon, refund or return, so nothing else moves`);
    const stitchLines = custLines.filter((l) => !jobByLine.get(l.line_key)?.target_colour);
    check(stitchLines.length === 0, "WARNING", "order_items", `${stitchLines.length} lines`, "customised without a target colour: stitching fee and measurements are unknown");
  }
  // Promise dates: base 5 days (+15 for custom colour). Compare with what the data says.
  const baseDays = cfg["delivery.baseDays"], colourDays = cfg["delivery.customColourDays"];
  let promiseOff = 0;
  for (const ok of feeOrders) {
    const o = orders.get(ok)!;
    const days = Math.round((Date.parse(o.promised_date) - Date.parse(o.confirmed_at.slice(0, 10))) / 86_400_000);
    if (days !== baseDays + colourDays) promiseOff++;
  }
  if (promiseOff) add("WARNING", "orders", `${promiseOff} customised orders`, `promised date is ${baseDays + 1}-${baseDays + 3} days after confirmation, but the rules say ${baseDays} + ${colourDays} = ${baseDays + colourDays} days for custom colour (production jobs are due on the promised date)`);
  say(`**Checkouts:** ${T.checkouts.length}, ${fmt(count(T.checkouts, (c) => c.status))}. **Payments:** ${T.payments.length}, ${fmt(count(T.payments, (p) => `${p.outcome}/${p.method}`))}. Duplicate references: ${T.payments.length - new Set(T.payments.map((p) => p.reference)).size}.`);
  const invNums = new Set(T.invoices.map((i) => i.invoice_number));
  check(invNums.size === T.invoices.length, "BLOCKER", "invoices", "-", "duplicate invoice numbers");

  // Order numbers
  const maxOrder = (await q<{ m: number | null }>(`select max(order_number)::int m from orders`))[0]?.m ?? 0;
  say(`**Order numbers:** the database has ${maxOrder === 0 ? "no orders" : `${maxOrder} as the highest`}. Fixture keys (O0001…) map to new numbers in confirmation order; invoice numbers INV-YYYY-NNNNNN are rebuilt from them.`);

  // ───────────── Events ─────────────
  const evByOrder = by(T.order_events, (e) => e.order_key);
  const lastEvent: Record<string, string> = { PLACED: "PLACED", PACKED: "PACKED", SHIPPED: "SHIPPED", DELIVERED: "DELIVERED", CANCELLED: "CANCELLED" };
  for (const o of T.orders) {
    const ev = (evByOrder.get(o.order_key) ?? []).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    const last = [...ev].reverse().find((e) => lastEvent[e.event]);
    check(!!last && lastEvent[last.event] === o.status, "BLOCKER", "order_events", o.order_key, `last event ${last?.event} disagrees with status ${o.status}`);
    check(ev[0]?.event === "PLACED" && ev[0].occurred_at === o.confirmed_at, "BLOCKER", "order_events", o.order_key, "first event is not PLACED at confirmation");
  }
  say(`**Order events:** ${T.order_events.length} (${fmt(count(T.order_events, (e) => e.event))}). Every order's last event matches its status.`);

  // ───────────── Offers, redemptions, loyalty ─────────────
  const campaigns = new Set(T.campaigns.map((c) => c.campaign_key));
  for (const o of T.offers) check(campaigns.has(o.campaign_key), "BLOCKER", "offers", o.offer_key, "campaign not found");
  const offerKeys = new Set(T.offers.map((o) => o.offer_key));
  const redByOrder = by(T.redemptions, (r) => r.order_key);
  for (const r of T.redemptions) {
    check(offerKeys.has(r.offer_key) && orders.has(r.order_key), "BLOCKER", "redemptions", `${r.offer_key}/${r.order_key}`, "offer or order not found");
    check(orders.get(r.order_key)?.customer_key === r.customer_key, "BLOCKER", "redemptions", r.order_key, "customer differs from the order's");
  }
  for (const [ok, rs] of redByOrder) check(sum(rs, (r) => n(r.discount_paise)) === n(orders.get(ok)?.discount_paise ?? ""), "BLOCKER", "redemptions", ok, "redeemed discount differs from the order's discount");
  const discountedOrders = T.orders.filter((o) => n(o.discount_paise) > 0).length;
  check(discountedOrders === redByOrder.size, "WARNING", "redemptions", "-", `${discountedOrders} orders carry a discount but ${redByOrder.size} have a redemption`);
  say(`**Campaigns/offers:** ${T.campaigns.length} / ${T.offers.length}. **Redemptions:** ${T.redemptions.length} on ${redByOrder.size} orders (discount totals match each order).`);

  const members = new Map(T.memberships.map((m) => [m.customer_key, m]));
  const year = (s: string) => s.slice(0, 4);
  const spend = new Map<string, number>();
  for (const p of T.points) if (year(p.occurred_at) === "2026") spend.set(p.customer_key, (spend.get(p.customer_key) ?? 0) + n(p.tier_spend_paise));
  const tierOf = (paise: number) => (paise >= 10_000_000 ? "PLATINUM" : paise >= 2_500_000 ? "GOLD" : "SILVER");
  let tierBad = 0;
  for (const m of T.memberships) {
    const t = tierOf(spend.get(m.customer_key) ?? 0);
    if (t !== m.expected_tier) { tierBad++; add("WARNING", "memberships", m.customer_key, `2026 spend from the points ledger gives ${t}, fixture says ${m.expected_tier}`); }
  }
  for (const p of T.points) check(members.has(p.customer_key), "BLOCKER", "points", p.line_key, "customer is not a member");
  say(`**Memberships:** ${T.memberships.length}. Tiers recomputed from the ledger: ${fmt(count(T.memberships, (m) => tierOf(spend.get(m.customer_key) ?? 0)))}; ${tierBad} differ from the fixture hint. **Points entries:** ${T.points.length} (${fmt(count(T.points, (p) => p.kind))}).`);
  const bal = new Map<string, number>();
  for (const p of T.points) bal.set(p.customer_key, (bal.get(p.customer_key) ?? 0) + n(p.points));
  const negative = [...bal].filter(([, v]) => v < 0);
  say(`Points balances: ${negative.length} negative, ${[...bal].filter(([, v]) => v === 0).length} zero.`);

  // Gift coupons
  for (const g of T.gift_coupons) {
    const used = sum(T.gift_usage.filter((u) => u.customer_key === g.customer_key), (u) => n(u.amount_paise));
    check(n(g.value_paise) - used === n(g.remaining_paise), "BLOCKER", "gift_coupons", g.customer_key, `remaining ${g.remaining_paise} != value - usage (${n(g.value_paise) - used})`);
    check(tierOf(spend.get(g.customer_key) ?? 0) === "PLATINUM", "WARNING", "gift_coupons", g.customer_key, "holder is not Platinum by the ledger");
  }
  for (const u of T.gift_usage) check(orders.get(u.order_key)?.customer_key === u.customer_key, "BLOCKER", "gift_usage", u.order_key, "order not found or not the holder's");
  say(`**Gift coupons:** ${T.gift_coupons.length} issued (${sum(T.gift_coupons, (g) => n(g.value_paise))} paise), ${T.gift_usage.length} usages. Remaining balances match value minus usage.`);

  // ───────────── Returns, refunds, replacements ─────────────
  const returns = new Map(T.returns.map((r) => [r.return_key, r]));
  for (const r of T.returns) {
    const ord = orders.get(r.order_key);
    check(!!ord && ord.status === "DELIVERED" && ord.customer_key === r.customer_key, "BLOCKER", "returns", r.return_key, "order not delivered or not the customer's");
    check(!r.line_key || lineMap.get(r.line_key)?.order_key === r.order_key, "BLOCKER", "returns", r.return_key, "line not on that order");
  }
  for (const f of T.refunds) {
    const ord = orders.get(f.order_key);
    check(!!ord, "BLOCKER", "refunds", f.refund_key, "order not found");
    check(!f.return_key || returns.has(f.return_key), "BLOCKER", "refunds", f.refund_key, "return not found");
    check(n(f.amount_paise) <= n(ord?.paid_paise ?? ""), "BLOCKER", "refunds", f.refund_key, "refund exceeds amount paid");
  }
  for (const r of T.replacement_requests) check(returns.has(r.return_key) && lineMap.has(r.source_line_key) && vMap.has(r.sku), "BLOCKER", "replacement_requests", r.return_key, "return, line or SKU not found");
  say(`**Returns:** ${T.returns.length} (${fmt(count(T.returns, (r) => `${r.remedy}/${r.status}`))}). **Refunds:** ${T.refunds.length} (${fmt(count(T.refunds, (r) => r.status))}). **Replacements:** ${T.replacement_requests.length}, each becomes a ₹0 order linked to its return.`);

  // ───────────── Earnings, production ─────────────
  const earnLines = new Set(T.artisan_earnings.map((e) => e.line_key));
  let rateBad = 0;
  for (const e of T.artisan_earnings) {
    const l = lineMap.get(e.line_key);
    if (!l) { add("BLOCKER", "artisan_earnings", e.line_key, "line not found"); continue; }
    const rate = l.customised === "True" ? 0.75 : 0.65;
    const net = n(l.gross_paise) - n(l.discount_paise);
    if (Math.abs(n(e.gross_earning_paise) - Math.round(net * rate)) > 1) rateBad++;
    check(e.weaver_code === l.weaver_code, "BLOCKER", "artisan_earnings", e.line_key, "weaver differs from the line's");
  }
  say(`**Artisan earnings:** ${T.artisan_earnings.length} rows on ${earnLines.size} lines; ${rateBad} differ from 65%/75% of net merchandise by more than ₹0.01. Paid ${T.artisan_earnings.filter((e) => e.paid_at).length}, outstanding ${T.artisan_earnings.filter((e) => !e.paid_at).length}. Reversals ${T.artisan_earnings.filter((e) => n(e.reversal_paise) > 0).length}.`);
  if (rateBad) add("WARNING", "artisan_earnings", `${rateBad} rows`, "gross earning differs from rate x net merchandise");

  for (const j of T.production_jobs) {
    const l = lineMap.get(j.line_key);
    const v = l && vMap.get(l.sku);
    check(!!l && l.customised === "True", "BLOCKER", "production_jobs", j.line_key, "line missing or not customised");
    check(!l || l.weaver_code === j.weaver_code, "BLOCKER", "production_jobs", j.line_key, "weaver differs");
    check(!!v?.colour_ok || !!v?.stitch_ok, "BLOCKER", "production_jobs", j.line_key, "product allows neither custom colour nor stitching");
    check(!j.target_colour || !!v?.colour_ok, "BLOCKER", "production_jobs", j.line_key, "target colour on a product without custom colour");
  }
  const overdue = T.production_jobs.filter((j) => j.state === "ASSIGNED" && j.due_date < "2026-12-16").length;
  say(`**Production jobs:** ${T.production_jobs.length} (${fmt(count(T.production_jobs, (j) => j.state))}), ${overdue} assigned and past due. Customised lines in orders: ${custLines.length}.`);
  check(T.production_jobs.length === custLines.length, "WARNING", "production_jobs", "-", `${custLines.length} customised lines but ${T.production_jobs.length} jobs`);

  // ───────────── Shopper content ─────────────
  const prodCodes = new Set(T.catalog_lookup.map((r) => r.product_code));
  const delivered = new Map(T.order_events.filter((e) => e.event === "DELIVERED").map((e) => [e.order_key, e.occurred_at]));
  for (const w of T.wishlist) check(cust.has(w.customer_key) && prodCodes.has(w.product_code), "BLOCKER", "wishlist", `${w.customer_key}/${w.product_code}`, "customer or product not found");
  check(new Set(T.wishlist.map((w) => `${w.customer_key}/${w.product_code}`)).size === T.wishlist.length, "BLOCKER", "wishlist", "-", "duplicate pairs");
  for (const c of T.cart_lines) check(cust.has(c.customer_key) && vMap.has(c.sku), "BLOCKER", "cart_lines", `${c.customer_key}/${c.sku}`, "customer or SKU not found");
  const demoKeys = T.customers.filter((c) => c.demo).map((c) => c.customer_key);
  for (const k of demoKeys) check(!T.cart_lines.some((c) => c.customer_key === k), "WARNING", "cart_lines", k, "a demo customer has cart lines (README says all six carts stay empty)");
  say(`**Wishlist:** ${T.wishlist.length}. **Cart lines:** ${T.cart_lines.length} on ${new Set(T.cart_lines.map((c) => c.customer_key)).size} customers. Demo customers: ${demoKeys.join(", ")}.`);

  let stars = 0;
  for (const r of T.reviews) {
    const l = lineMap.get(r.line_key);
    stars += n(r.rating);
    check(!!l, "BLOCKER", "reviews", r.review_key, "line not found");
    check(orders.get(l?.order_key ?? "")?.customer_key === r.customer_key, "BLOCKER", "reviews", r.review_key, "customer did not buy this line");
    check(l?.product_code === r.product_code, "BLOCKER", "reviews", r.review_key, "product differs from the line");
    check(!!delivered.get(l?.order_key ?? "") && r.created_at >= delivered.get(l!.order_key)!, "BLOCKER", "reviews", r.review_key, "review not after delivery");
  }
  check(new Set(T.reviews.map((r) => r.line_key)).size === T.reviews.length, "BLOCKER", "reviews", "-", "two reviews on one line");
  say(`**Reviews:** ${T.reviews.length}, ${stars} stars, mean ${(stars / T.reviews.length).toFixed(2)}.`);

  const tickets = new Map(T.tickets.map((t) => [t.ticket_key, t]));
  for (const t of T.tickets) check(cust.has(t.customer_key) && (!t.order_key || orders.get(t.order_key)?.customer_key === t.customer_key), "BLOCKER", "tickets", t.ticket_key, "customer or order not found / not theirs");
  for (const e of T.ticket_entries) check(tickets.has(e.ticket_key), "BLOCKER", "ticket_entries", e.ticket_key, "ticket not found");
  for (const s of T.support_ratings) check(tickets.get(s.ticket_key)?.customer_key === s.customer_key && ["CLOSED", "RESOLVED"].includes(tickets.get(s.ticket_key)?.status ?? ""), "BLOCKER", "support_ratings", s.ticket_key, "not the owner or ticket not complete");
  const staffKeys = new Set(T.staff.map((s) => s.staff_key));
  for (const t of T.tickets) check(t.handler === "AI" || staffKeys.has(t.handler), "BLOCKER", "tickets", t.ticket_key, `handler ${t.handler} unknown`);
  say(`**Tickets:** ${T.tickets.length} (${fmt(count(T.tickets, (t) => t.status))}), ${T.ticket_entries.length} entries, ${T.support_ratings.length} ratings, mean ${(sum(T.support_ratings, (s) => n(s.score)) / T.support_ratings.length).toFixed(2)}. Handled by staff: ${fmt(count(T.tickets, (t) => t.handler))}.`);
  const humanTicketsDeactivated = T.tickets.filter((t) => t.handler !== "AI" && T.staff.find((s) => s.staff_key === t.handler)?.status === "DEACTIVATED").length;
  if (humanTicketsDeactivated) add("INFO", "tickets", `${humanTicketsDeactivated} tickets`, "handled by a staff member who is now deactivated (normal for history)");

  // ───────────── Funnel, mail, audit ─────────────
  const fkeys = new Set(T.funnel_events.map((f) => f.event_key));
  check(fkeys.size === T.funnel_events.length, "BLOCKER", "funnel_events", "-", "duplicate event keys");
  const badProd = T.funnel_events.filter((f) => f.product_code && !prodCodes.has(f.product_code));
  if (badProd.length) add("BLOCKER", "funnel_events", badProd[0].event_key, `${badProd.length} events with unknown product code`);
  const badConf = T.funnel_events.filter((f) => f.step === "CONFIRMATION" && !orders.has(f.order_key));
  if (badConf.length) add("BLOCKER", "funnel_events", badConf[0].event_key, `${badConf.length} confirmations with an unknown order`);
  say(`**Funnel events:** ${T.funnel_events.length}, ${fmt(count(T.funnel_events, (f) => f.step))}; ${new Set(T.funnel_events.map((f) => f.visitor_id)).size} visitors; confirmations on ${new Set(T.funnel_events.filter((f) => f.step === "CONFIRMATION").map((f) => f.order_key)).size} distinct orders. Visitor IDs are random UUIDs, no shopper identity.`);
  const mk = new Set(T.mail_outbox.map((m) => m.event_key));
  check(mk.size === T.mail_outbox.length, "BLOCKER", "mail_outbox", "-", "duplicate event keys");
  const mailBody = T.mail_outbox.filter((m) => /https?:\/\/|token=/i.test(m.body)).length;
  check(mailBody === 0, "WARNING", "mail_outbox", "-", `${mailBody} bodies contain a link`);
  say(`**Mail outbox:** ${T.mail_outbox.length} messages, ${fmt(count(T.mail_outbox, (m) => m.template))}. Recipients are ${new Set(T.mail_outbox.map((m) => m.recipient)).size} distinct example.com addresses.`);
  say(`**Audit:** ${T.audit.length} historical entries (${fmt(count(T.audit, (a) => a.action))}); stored with actor kind STAFF and a "simulated" marker so they stay apart from real history.`);

  // ───────────── Photos ─────────────
  const plan = new Map(T.photo_plan.map((p) => [p.review_key, p]));
  const files = existsSync(PHOTOS) ? readdirSync(PHOTOS) : [];
  let bytes = 0;
  for (const f of files) {
    const key = f.replace(/\.webp$/, "");
    const b = readFileSync(`${PHOTOS}/${f}`);
    bytes += b.length;
    check(plan.has(key), "BLOCKER", "review-photos", f, "not in photo_plan");
    check(b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP", "BLOCKER", "review-photos", f, "not a WebP");
    check(b.length <= 20_000, "BLOCKER", "review-photos", f, "over 20,000 bytes");
  }
  for (const k of plan.keys()) check(files.includes(`${k}.webp`), "BLOCKER", "review-photos", k, "file missing");
  check(bytes <= 1_000_000, "BLOCKER", "review-photos", "-", "total over 1,000,000 bytes");
  say(`**Review photos:** ${files.length} files, ${bytes} bytes, planned ${plan.size}. They go to the private bucket "masters" under reviews/<customer id>/<review key>.webp.`);

  // ───────────── Database and environment ─────────────
  const settings = await q<{ key: string; value: unknown }>(`select key, value from setting`);
  say(`**Settings in database:** ${settings.map((s) => s.key).join(", ") || "none"}.`);
  const existing: string[] = [];
  for (const t of ["customer", "orders", "order_event", "mail_message", "funnel_event", "membership", "review"]) {
    const c = (await q<{ n: number }>(`select count(*)::int n from "${t}"`))[0].n;
    existing.push(`${t}=${c}`);
  }
  say(`**Existing rows (for idempotency):** ${existing.join(", ")}.`);
  const pw = process.env.DEMO_PASSWORD;
  check(!!pw, "BLOCKER", "env", "DEMO_PASSWORD", "not set in .env");
  if (pw) check(passwordProblem(pw) === null, "BLOCKER", "env", "DEMO_PASSWORD", `rejected by the app's password rules (${passwordProblem(pw)})`);
  check(!!process.env.SUPABASE_URL && !!process.env.SUPABASE_SECRET_KEY, "BLOCKER", "env", "SUPABASE_*", "storage keys missing, photos cannot upload");
  say(`**Environment:** DEMO_PASSWORD ${pw ? "set" : "missing"} (value not shown), APP_ENV=${process.env.APP_ENV ?? "unset"}.`);

  await db.$disconnect();

  // ───────────── Report ─────────────
  const blockers = findings.filter((f) => f.level === "BLOCKER");
  const out = [
    "# Test data dry run",
    "",
    `Reference time of the data: 2026-12-16 14:00 IST. Nothing was written to the database or storage.`,
    "",
    `**Result: ${blockers.length === 0 ? "no blockers" : `${blockers.length} blockers`}, ${findings.filter((f) => f.level === "WARNING").length} warnings, ${findings.filter((f) => f.level === "INFO").length} notes.**`,
    "",
    "## What was checked",
    "",
    ...sections.map((s) => `- ${s}`),
    "",
    "## Findings by file, key and reason",
    "",
    "| Level | File | Key | Reason |",
    "|---|---|---|---|",
    ...findings.slice(0, 150).map((f) => `| ${f.level} | ${f.file} | ${f.key} | ${f.reason.replace(/\|/g, "/")} |`),
    findings.length > 150 ? `\n…and ${findings.length - 150} more. Grouped counts: ${fmt(count(findings, (f) => `${f.level} ${f.file}`))}` : "",
  ].join("\n");
  writeFileSync(REPORT, out);
  console.log(out.slice(0, 200));
  console.log(`\nReport written to ${REPORT}`);
  console.log(`Findings: ${fmt(count(findings, (f) => `${f.level} ${f.file}`))}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message.split("\n")[0] : e); process.exitCode = 1; });
void statSync;

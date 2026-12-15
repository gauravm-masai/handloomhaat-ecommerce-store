# HandloomHaat | Checkout implementation guide
15 December 2026 · Companion to HandloomHaat-Checkout.html

Use the HTML as an offline design reference for PRD-01 J16–J19. It starts as a simulated signed-in shopper. Use fictional details only. Orders and addresses entered at purchase remain in local browser storage. Its 27-product catalogue snapshot, starter bag, two addresses, 500 points, WEAVE10, delivery estimates and text invoice are examples. The file contains no real payments, email, location service, live database or staff interfaces.

## First implementation slice

Read CLAUDE.md, engineering decisions, PRDs 01–07, current Prisma schema and brand guide. Use the existing Next.js shell and server cart. Inventory every visible string, field, asset, rule, editor, permission and invalidation event. Extend the existing models where necessary. Start with one authenticated order from an actual cart through simulated UPI success, saved order, invoice and duplicate callback test.

| Editable content or state | Authoritative source and ownership |
|---|---|
| Labels, step copy, errors, accessibility text and messages | Published UiString and scoped placements, Marketing & Loyalty Manager |
| Product imagery, variant, price, stitching eligibility and availability | Product, ProductImage and Variant, Catalog Manager |
| Offer terms, membership, points and gift coupon rules | Marketing & Loyalty Manager via campaign, offer and loyalty records |
| GST setting, invoice template and payment reconciliation | Finance settings and payment records under PRD-07 grants. AI Finance Agent verifies simulated outcomes and issues invoices |
| Delivery dates, packaging and support terms | Fulfilment settings and approved policies. Map editor permissions against PRDs 04 and 06 before enabling writes |
| Address, gift note, measurement reference and selected benefits | Authenticated customer and authorised records only. No merchandising editor may overwrite them |
| Edit, publish and audit permissions | Access Administrator. Separate draft editing from publishing |

All customer-facing content and business settings must come from authoritative records. Use the homepage live update mechanism with revisioned events, after-commit invalidation and reconnect reconciliation. Preserve valid input. Refresh affected active quotes and require review when price, eligibility, dates or terms change. Never rewrite a confirmed invoice from current product data.

## Page and flow

1. Enter from a nonempty signed-in bag. Preserve shopping context on Back. Use one h1, labelled progress steps and a parchment summary alongside the form. Stack on narrow screens, keep payable amount visible before payment, support keyboard navigation and announce errors and updated totals.
2. Select an owned saved address or enter a new one. Allow separate billing. Offer Use my location only after an explicit click, request permission, resolve editable city and PIN through the approved service and retain manual entry on denial or failure. All valid Indian PIN codes qualify for free delivery. Derive dates per configured line.
3. Fulfil complimentary wrapping, gift message and package price suppression without affecting the buyer invoice. Validate and escape user input. Discard disabled gift options from the submitted order.
4. Use one authoritative quote across bag, checkout, payment and invoice. Show quantities, selected SKU, colour, size, extras, stitching design, measurement profile and delivery date. Keep integers in paise and apply the specified rounding once. Display adjustments and total before any payment.
5. Apply the single largest eligible discount according to PRD-05. Exclude custom colour and stitching fees from benefits. Use only unexpired points against undiscounted merchandise, one rupee per point. Allocate proportionally to eligible lines. Revalidate after changes. Handle valid gift coupons as payment under the applicable rules. Points accrue on delivery on eligible paid merchandise, never on payment success.
6. PRD-07 specifies configurable inclusive 18% GST. For the sample setting round discounted gross × 18/118 to the nearest rupee. Do not add GST again or reduce taxable gross for points or gift coupon payments. Skip payment for zero payable and issue the required zero-balance invoice.
7. Support simulated UPI, card and net banking only. Never request real payment credentials. Lock the reviewed quote version to a checkout attempt. Validate customer ownership, availability, payment reference, amount and outcome server-side. Prevent duplicate submits, replay and stale responses with idempotency keys and unique database constraints.
8. On failure retain choices and bag, consume no benefits and allow retry. On verified success commit order, line snapshots, benefit debits, cart changes and an outbox event atomically. Issue one invoice, fulfilment request and simulated notification per order. Make confirmation and history read-only. Show the same order ID, paid amount, billing details, configured lines and included tax on all applicable surfaces. Authorise every invoice download.
9. When payment status is uncertain, reconcile before retrying. Handle expired sessions, withdrawn products, changed balances, interrupted requests and two-tab submissions. Keep private data out of shared caches and logs.

## Acceptance checks

- Starter order of ₹20,999 merchandise plus ₹1,850 stitching totals ₹22,849. WEAVE10 takes ₹1,850 off the saree. Apply 500 points to the kurta. Pay ₹20,499 with ₹3,203 GST included. Removing benefits restores the original amount.
- Reject invalid codes and excess points. Exercise a discounted-only order, mixed eligibility, zero payable, separate billing, invalid PIN, denied geolocation, gift packaging and custom delivery dates.
- Simulate each payment method, failure then retry, repeated success, reload and cross-tab replay. Confirm exactly one order, points debit, invoice, confirmation and fulfilment event. Test a second customer cannot access these records.
- Verify published manager edits in two open tabs and unchanged historical snapshots. Run repository lint, type, unit, integration, accessibility and browser checks before release.

The offline reference implements manual address entry, a single demonstration offer, points, simulated payment and local order history. Connected location lookup, gift coupon balances, manager publication, server persistence, live repricing, PDF generation and fulfilment belong in the application.

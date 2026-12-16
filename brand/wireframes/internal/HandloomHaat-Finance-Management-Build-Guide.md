# HandloomHaat | Finance Management implementation guide

Companion to HandloomHaat-Finance-Management.html · Desktop · PRD-07 J01–J06

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-07-Finance-Management.md, this guide and the companion HTML. Inspect the current internal workspace, checkout, order, returns, loyalty and support services and Prisma migrations first. Start with Component 1. State acceptance criteria, affected files, schema impact and tests before editing. Implement one component at a time. Preserve records and existing customer flows. Verify outcomes, explain the database changes and follow the project checkpoint. Do not stage, commit or push.

## Contract

Follow decisions.md, engineering architecture, low-level design, coding practices and the brand guide. Use PRD-01 for order history, PRD-02 for access and settings, PRD-03 for catalog prices, PRD-05 for rewards, PRD-06 for support and eligibility, and PRD-09 for AI boundaries.

The HTML uses fictional records and simulated outcomes. Reload resets changes. Reuse the repository’s actual authorization and pricing services. Keep all payments, refunds and messages simulated. Never collect real payment credentials, initiate transfers or expose demo success/failure controls as finance permissions. Accounting, reconciliation, tax administration, artisan payouts and detailed financial reports are outside scope.

## 1. Workspace, permissions and queue

Inspect src/app/internal, its layout and catch-all, src/components/staff, src/modules/staff-auth and src/modules/access. Register /internal/finance using the current role-aware landing and navigation conventions. Provide Refund requests, Payment enquiries, Payment attempts, Invoices and Financial settings. Keep payment attempts and invoices read-only supporting records with minimum necessary access. If existing policies lack appropriate read grants, define explicit scoped reads for the manager rather than granting AI verification or issuance privileges.

| Actor | Authorized work |
| --- | --- |
| AI Finance Agent | payment.verify, invoice.issue and refund.prepare under the service identity |
| Human Finance Manager | payment.dispute.advise, refund.process and settings.financial.change |
| AI and human support | refund.request for eligible records. Human Support retains complaint ownership. |
| Shopper | Only personal order, payment, refund and invoice data |

Enforce permissions on every server read, download and mutation. Preserve reserved human decisions even under combined roles. Capture actual actor, time, reason, affected record and outcome. Protect internal notes and minimize billing data. Do not expose another shopper’s records through guessed IDs, cached pages or assistant tools.

Use existing desktop staff controls, approved logo, Soft Sage sidebar, Warm Ivory canvas, Peacock headings, Madder Red actions and Warm Taupe labels. Reuse global tokens, Source Serif 4, Inter and tabular figures. Right-align monetary totals. Support keyboard navigation, dialog focus return, named controls, status text, empty, loading, retry, permission-denied and stale-review states. Compare 1280 and 1440 px layouts.

Build queue counts from the same data as the filtered list. Search by refund, ticket, order, payment reference and customer. Filter Requested, Pending review, Processing, Completed and Declined. Use stable server pagination. Show proof, order lines, quantities, original invoice, payment attempts, prior decisions, reservations and payment destination before approval.

## 2. Prepaid verification and invoice retrieval | J01–J02

Inspect src/modules/checkout/service.ts, pricing.ts and tax.ts, src/modules/orders/service.ts, PaymentAttempt, Invoice and current confirmation transactions. Keep the existing checkout as the authoritative path.

1. Match the simulated UPI, card or net banking result to its reference, checkout attempt and final payable amount. Record every attempt. Flag inconsistencies with the reason. Only a matching successful outcome can confirm a payable order.
2. Preserve failed checkouts for retry. Consume no coupon or points on failure. Enforce one order, invoice, fulfilment release and set of loyalty events per successful confirmation despite repeated or concurrent callbacks.
3. For zero payable skip the payment attempt. Confirm normally and create a uniquely numbered ₹0 invoice. Do not introduce cash on delivery.
4. Generate Invoice.snapshot once with original billing identity, dates, order and invoice references, line quantities and prices, customisation, allocated discounts, points, gift coupon, payment terms and free delivery. Repeated downloads must use the same immutable snapshot after catalog or settings changes. Gift wrapping never removes the buyer’s priced invoice.
5. Use integer paise and the project rounding helpers. Included tax is the discounted tax-inclusive value times rate divided by 100 plus rate, with the denominator grouped. Round the GST amount to the nearest rupee. Points and gift coupons are payment methods and leave the tax base intact. Check ₹1,180 at 18% yields ₹180 included tax and a ₹1,180 total.

## 3. Payment enquiries | J03

Connect to the Human Support ticket and its authenticated context. Reuse an existing durable enquiry relation or propose an additive migration if missing. Show the exact question, order, amount, attempts, payment references and discrepancy. Require a confirmed or unconfirmed finding and supporting reason. Save the manager and time, return facts privately to Support and leave ticket ownership unchanged. Support replies to the customer. Never create a second order, alter unrelated records or treat a finding as refund approval.

Test TK-1082 and HH-9301 in the wireframe. One failed and one verified attempt are visible. Confirming the recorded payment alone cannot establish what happened at a customer’s bank.

## 4. Refund preparation | J04

Trace src/modules/returns/cancel.ts, advance.ts, rules.ts and service.ts and the original order item allocations. Use RefundRequest.businessKey to reuse a request on retries. Link supportReference, order, affected units, reason, payment and confirmed cancellation or received and accepted return. Pickup and receipt are automated one-minute steps. A pickup request alone cannot progress to approval.

- Use RefundLine.unitOrdinals for the actual affected units and persisted moneyPaise, couponPaise and pointsPaise. Never calculate a production partial refund by simply dividing the order total. Preserve original line rounding, discounts and payment splits.
- Include paid customisation on damaged, defective or wrong items. Delivery is free. Restore gift coupon value only to its original coupon. Keep redeemed points separate from money. PRD-05 determines whether the points remain restorable.
- Exclude units already reimbursed or reserved. Show proposed money and coupon amounts, prior refunds, in-flight reservations and remaining balances by source. Recheck quantities and balances at approval under transaction protection. Reject stale versions, duplicate units, excessive amounts and mismatched evidence.
- Verify RF-207 with two ₹1,000 units and ₹100 in points. One unit returns ₹950 to the original payment method. Its ₹50 points allocation stays separate. RF-208 illustrates ₹13,500 including customisation, split into ₹10,500 money and ₹3,000 coupon.

## 5. Human decision and processing | J05–J06

AI prepares the calculation and leaves it pending. A manager can ask Support for clarification, decline with a reason or confirm the eligible proposed refund. Retain a clarification dependency in Pending review and prevent approval until answered. Display the prior question and new evidence on return. Keep private reviewer notes separate from customer-facing copy.

On approval check the actor, current status, request version, original payment and available units again. Record reviewerId, reviewedAt, reviewNote and immutable decision history. Reserve the amount and transition once to Processing. A decline releases any applicable reservation, makes no transfer and updates Support.

Use RefundAttempt and a stable operation reference. Keep Processing until simulated confirmation. On failure record the attempt and release the reservation safely for human retry. Never send a success message on failure. On success finalize the approved amount once with the provider reference. Defend against duplicate, concurrent and late results. Keep one effective refund even after retries.

Show the same request reference, affected lines, amount, status and confirmed reference in Finance, Support and the buyer’s order history. Simulate review, completion and decline messages through the Mail Outbox. Preserve original invoices. Show the post-refund balance separately. Apply PRD-05 restoration and reversal only to eligible affected units. Do not restore the same points again when a cancellation is followed by refund confirmation.

## 6. Financial settings | PRD-02 J10

Read live settings for included GST, stitching minimum, stitching percentage and custom colour percentage. The prototype starts at 18%, ₹799, 10% and 25%. Use project validation and shared pricing logic. Show a preview against ₹1,180 and ₹10,000. At defaults stitching costs ₹1,000 and custom colour ₹2,500 on ₹10,000. Store actor, time and previous and new values. Apply committed changes to new orders only. Preserve issued invoices, old order terms and refund allocations. Operational settings remain with Support.

## Verification and handoff

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build as applicable using isolated fixtures. Include direct permission denials, payment mismatch, zero checkout, repeated invoice retrieval, held clarifications, over-refund attempts, stale reviews, duplicate callbacks, failed retry and cross-role consistency.

For the demo, review RF-207, enter a reason, approve, simulate failure, retry and simulate success. Check ₹950 remains unreserved. Open RF-209 to verify pickup alone offers no approval. Inspect TK-1082, the ₹0 invoice and the GST example. Report actual test evidence, unresolved dependencies, screenshots, changed files and migrations. Explain the server transaction in plain language, review the diff and follow CLAUDE.md before proceeding.

# HandloomHaat | Business Analytics implementation guide

Companion to HandloomHaat-Business-Analytics.html · Desktop · PRD-08 J01–J08

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-08-Business-Analytics.md, this guide and the companion HTML. Inspect the internal route structure, Prisma schema, permissions, event capture and existing reporting queries. Implement the read-only Business Owner workspace one component at a time, beginning with Component 1. State acceptance criteria, files, data and migration impact and tests before editing. Preserve the existing store and customer records. Run the checks, demonstrate each component and observe the project checkpoint. Do not stage, commit or push.

## Scope and design

Follow decisions.md, engineering architecture, low-level design, coding practices and brand/HandloomHaat-Brand-Guide.md. PRD-02 governs access. Reuse definitions and business outcomes from PRD-01 and PRD-03 through PRD-07. Apply PRD-09 to all AI-related metrics.

The HTML uses 57 Batch 1 catalog records and deterministic example activity for 60 complete days plus today. It illustrates aggregate interactions and calculations. Its live view is a simulation. Reloading or refreshing does not query the store. Do not ship fixture arrays, fabricated tier splits, the in-browser generator or client-side access checks. Build server aggregates over actual records. Exclude accounting, tax reports, artisan settlements and embedded GA4 reporting.

Reuse the internal shell, approved logo, Source Serif 4 headings, Inter controls and tabular figures. Use the global Soft Sage, Warm Ivory, Peacock, Madder Red, Warm Taupe and Antique Gold tokens. Keep the two headline amounts equally prominent. Use solid and dashed lines, clear legends, keyboard-accessible chart values and an equivalent data table. Provide visible focus, labeled date inputs, semantic headings and accessible dialogs. Check 1280 and 1440 px, keyboard-only use, zoom and long Indian currency numbers.

## 1. Access, reporting calendar and overview | J01

Use src/app/internal, its catch-all and the existing role-aware staff landing and navigation. Suggested root is /internal/analytics. Inspect src/modules/access/permissions.ts. Business Owner has report.dashboard.view, report.report.view and report.metric.view. Use the appropriate server guard for each route, loader, drill-down and query. Do not invent an Analytics Manager role. Marketing-only users retain their scoped PRD-05 reports. Deny other direct links and requests without the grant, including access administrators. No operational actions or permission management in these screens.

Return only aggregates. Exclude customer identifiers, support transcripts, case notes, photos, measurements, generated imagery and contact information from responses and logs. Use maker attribution from public catalog records. Preserve deactivated accounts in historical sales totals. Check cache separation by permissions and normalized filters.

- Default to 30 complete IST calendar days ending yesterday. Compare with the immediately preceding equal-length interval. Example for 16 December 2026 is 16 November–15 December versus 17 October–15 November. Convert local boundaries to half-open UTC intervals. Use the closing date for historical balances and period-end statuses.
- Support 7 days, 30 days, today, custom dates, refresh and reset. Show both periods, partial-day label and last successful refresh in IST. Preserve dates when opening reports and metric details. Preserve local filters on refresh. Clear filters on explicit reset. Reject reversed dates and future boundaries.
- Expose booked sales, net collections, confirmed orders, average order value, completed monetary refunds and outstanding tickets. Open each card into daily detail. Use sums for flows, a weighted ratio for average order value and the closing snapshot for outstanding tickets. Never sum snapshot balances.
- Render true zero, no denominator and unavailable sources differently. If the comparison is zero, show the absolute change without a percentage. Show a retry state for unavailable data. Label simulated payment, refund and delivery outcomes.
- Extend the project setup script with isolated, rerunnable sample orders and visits covering at least 60 complete days. Preserve existing data, avoid duplicate confirmations and never run seed logic on dashboard load. Include idle days, prior zeroes, later refunds, partial cancellations, a deactivated buyer and a zero-payable order.

## 2. Sales and orders | J02

Group distinct confirmed orders by confirmation date, payment method and fulfilment status. Exclude failed attempts, retried confirmations and duplicate joins. Sum immutable confirmed payable amounts after discounts, points and gift coupon applications, including extras and included tax. Divide by distinct order count. Use exact paise for aggregation and round only for display.

Include Diwali coupon orders and show redeemed gift value separately. Count affected cancellations by distinct order and allocated cancelled value. Keep partially cancelled orders out of the fully cancelled bucket. Preserve booked amounts when refunds occur later. Test two orders of ₹2,000 and ₹4,000 giving ₹6,000 booked and ₹3,000 average. Later ₹500 refund belongs to its completion period.

## 3. Customers and funnel | J03

Count registrations and distinct purchasing customers separately. Find each buyer’s first confirmation over complete history. A purchase before the window makes the buyer returning even if the account has since been deactivated. Each buyer appears once.

Inspect FunnelEvent and FunnelStep. Capture PRODUCT_VIEW, CART, CHECKOUT, CONFIRMATION, STYLIST and TRY_ON using a random first-party visitor cookie and unique eventKey. Document the cookie in the privacy notice. Store no email, name or AI content in funnel data. Sessionize by visitor and event time, splitting after 30 minutes of inactivity. Read enough preceding events to handle boundary sessions. Deduplicate repeats and require the steps in sequence. Count only a subsequent confirmation in the same session for each AI feature. The same session can use both. Verify 8 confirmations from 100 product-view sessions gives 8%. A fresh event must appear on the next live refresh. GA4 traffic sources and devices remain deferred.

## 4. Products and crafts | J04

Use immutable order-time identifiers and labels for category, weave, fabric, state, product and assigned maker. Check whether historical snapshots contain all dimensions. Propose additive capture for missing fields and mark unknown history explicitly. Do not substitute current catalog values silently.

Intersect all five filters and rank by units or merchandise value. Calculate merchandise after allocated discounts and points, excluding delivery and service charges. Reconcile merchandise plus custom colour and stitching charges less gift coupon redeemed to confirmed payable totals. Avoid double deductions. Count both-service units once in personalised totals and once in each applicable service. Verify historical attribution survives a product rename and maker correction.

## 5. Artisan production | J05

Group ProductionJob by assigned Weaver, including updates entered by staff for makers without a login. For the assignment cohort show ready by closing time, overdue unfinished past due date and remaining unfinished work using historical readyAt. Display the period meaning. Do not attribute jobs to the reporting manager. Keep Production stages and Delivery performance labeled Coming soon. No fabricated stage estimates or operational controls.

## 6. Marketing and loyalty | J06

Share PRD-05 query logic with the Marketing workspace. Filter by campaign, retain historical references after deactivation or deletion, count distinct confirmed orders per offer campaign and sum actual discount allocations once. No editing, view counts or click counts.

Show programme enrolments, closing membership by tier and a points statement. Closing equals opening plus earned, signed adjustments and restorations less redemptions, expiry and reversals. Use actual ledger events and historical tier qualification including refunds and the January reset. Label programme-wide metrics separately from the campaign filter. Compare identical filters against Marketing results.

## 7. Customer support | J07

Use ticket history and status events, excluding chats without a ticket. Count distinct opened, resolved, reopened and outstanding tickets at the appropriate event or closing time. Reopening preserves the original ID. Reconstruct state at the reporting cutoff without leaking future resolutions. Count human handoff once per ticket across reassignments.

Classify resolved tickets as AI-only or human-assisted. Measure first submission to final resolution. Use the median including the midpoint of the two central durations for even groups. Exclude unrated cases from the average and show rating counts. No private detail links.

## 8. Payments and refunds | J08

Group simulated PaymentAttempt outcomes by method. Count every distinct attempt, then deduplicate verified collections by successful receipt. Zero-payable confirmations are orders without a payment receipt. Use receipt timestamps independently of booking timestamps. Report monetary refunds separately from coupon and points restoration. Net collections equal verified money received less confirmed completed monetary refunds during the selected window. Deduplicate repeated callbacks and preserve negative net periods.

Show requested, pending review and processing snapshots at close and declined and completed outcomes by date. Label time bases. Show counts and amounts for disputes and refunds awaiting human review. Use PRD-07 records and history. Never expose approval actions, payment credentials or complaint notes.

## Verification and handoff

Use controlled IST clocks, isolated database fixtures and role-specific browser tests. Test period boundaries, zero prior, unavailable sources, live refresh, cross-role denials, no private payloads, repeated events, historical snapshots and reconciliation across reports. Review query plans and indexes, avoid loading raw transactions into the client and paginate long rankings.

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build as applicable. Report verified results, screenshots, data gaps, changed files and migrations. Demo the booked sales detail, switch periods, intersect craft filters and compare the loyalty closing statement and net collections to their source aggregates. Review the diff and follow CLAUDE.md before proceeding.

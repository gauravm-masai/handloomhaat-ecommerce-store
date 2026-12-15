# HandloomHaat | Phase 3 — Order tracking, returns and support
Desktop wireframe companion for Claude Code

Open HandloomHaat-Aftercare.html. The three tabs share fictional transactions in memory. Refresh to reset. The order selector switches scenarios. The sidebar clock and support response controls demonstrate external events only. Do not expose them to shoppers in the application.

| Scenario | Try in the preview |
|---|---|
| HH-1048 | Cancel the standard kurta while the customised Mayil saree remains in production. Check the pending refund and open support from the item. |
| HH-1036 | Return the standard saree or request a same-product exchange. The stitched piece limits reasons. Use Preview next minute twice to see pickup and receipt. |
| HH-1012 | The window has closed. Open support for human review. |
| HH-1051 | Inspect the standard cancellation window and simulate packing, shipment and delivery. |
| Help | Ask about delivery, request human assistance, submit a ticket, simulate a resolved enquiry, rate and reopen it. Sign out to test public FAQs. |

## First implementation slice

Read CLAUDE.md, engineering decisions, PRD-01 J19–J22 and J25–J28, PRD-02, PRD-04 through PRD-07, and the existing order, account and invoice code. Reuse the signed-in order detail and existing invoice route. Add a returns view and public support centre using current routing conventions. Carry the selected order and line through navigation. Link from My Account, order confirmation, bag and global navigation. Start with one mixed order, one eligible line cancellation and its support context, then implement returns and exchanges.

Use the global header, footer, typography and tokens. On desktop use a wide detail column and narrower summary or case history. Preserve keyboard focus and dialog return, visible step labels, live status announcements and drafts after validation errors. Include loading, retry, offline, no orders, no eligible items and no tickets states. Use accessible time labels and IST dates.

## 1. Tracking and cancellation

- Query authenticated customer records server-side on each action. Use immutable purchase snapshots for configuration, price, policy and shipping address. Show per-line customisation, applicable ETA, current milestone, history, payment, invoice and support links.
- Standard orders start packing after the configured ten-minute wait. Mixed orders wait ten minutes from the last customised item becoming ready. Show Being made until then. The weaver records readiness. The AI support agent starts shipping automatically with the PRD-04 end-of-day fallback at 23:59 IST. Once started, packed, shipped and delivered follow at one-minute intervals. Emit each customer notification exactly once. No customer or staff shortcut may advance shipping.
- Offer cancellation for standard lines before packing only. Allow whole-order selection when all qualify. Explain exclusions. Show affected lines and expected refund, then recheck under concurrency control at confirmation. Cancel once, leave other lines unchanged and prevent cancelled items shipping. Reuse the same refund request on retry.

## 2. Returns, exchanges and refunds

- Evaluate each line against delivery and the terms at purchase. The seven-calendar-day window includes the final eligible day. Customised items require damage, defect or wrong item. Route late, unclear and disputed claims to a human. Show the existing active request instead of duplicating it.
- Accept evidence with type and size validation, private storage, retry and authorised access. Keep the description on failure. Confirm the remedy and pickup address before starting pickup. Pickup and receipt take one simulated minute each. Record timestamped milestones and preserve the original line reference.
- Exchanges use the same product and configuration, linked to a new order. Credit the original payment, reconcile differences and charge nothing extra for damaged, defective or incorrect goods. Use the standard fulfilment engine for replacements.
- Send finance the original payment reference, affected lines, reason and amount allocation. Only the Human Finance Manager processes refunds. Distinguish requested, pending review, processing, completed and declined. Show estimates separately from confirmed amounts. Return money and gift value to the original sources. Apply PRD-05 reward reversals once per affected line. Account deactivation must respect open claims.

## 3. Customer support

- Guests can access FAQs and policies. Require sign-in before private chat, attachments, order disclosure, tickets or human escalation. Restore the selected question and verify ownership after sign-in. Never disclose another customer's records.
- Use current published content, order status and authorised finance facts. Clarify ambiguous lines. Do not invent missing information. Enforce the shared 20-message daily AI quota with stylist and image search. Keep FAQs and direct ticket submission available during outages or quota exhaustion.
- Create tickets idempotently with a unique ID, optional order line, issue, attachments and conversation context. General enquiries need no order. Escalate complaints, requests for a person, restricted decisions and unresolved uncertainty to Human Support. Payment, safety and legal issues are high priority. Queue when no executive is available. Stop autonomous actions on assigned cases. Human Support retains ownership when consulting Finance.
- Show public replies, status, next action and simulated notifications. Keep internal notes private. Do not resolve while promised actions remain pending. Reopen with the same ID, history and evidence. Bind a rating to its completed interaction and owner.

## Ownership and live delivery

Inventory each field and editor before shipping. Customer Support owns published help, policy and permitted non-financial settings. Finance owns financial settings and confirmed refunds. Artisan records supply production readiness. Catalog supplies product references. Marketing & Loyalty owns shared storefront strings, navigation and benefit rules. Assign explicit editing permissions for FAQ and information content to satisfy the project’s database-driven requirement. Access Administrator grants permissions. Keep business decisions in the owning services.

Publish content revisions and private order events after commit. Invalidate scoped caches, update open tabs immediately, deduplicate events and reconcile on reconnect. Never cache private payloads publicly. Verify two customers, denied access, repeated submissions, races at packing, boundary dates, mixed orders, evidence retry, linked replacements, finance decisions, quota fallback and ticket reopening. Run repository type, lint, integration and browser suites.

The preview uses a sample shopper, selected catalogue images, rule-based replies, simulated timings and in-memory actions. File selection records a filename only. It sends no messages, uploads no evidence and processes no real financial transactions. Replace sample data, clock controls, status shortcuts and local session switches with authenticated services.

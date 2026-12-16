# HandloomHaat | Customer Support implementation guide

Companion to HandloomHaat-Customer-Support.html · PRD-06 J01–J09 · Desktop

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-06-Customer-Support.md, PRD-09, this guide and the companion HTML. Inspect the current internal shell, shopper help pages, support services, order workflows and Prisma migrations. Start with Component 1. Before editing, state acceptance criteria, affected files, database impact and tests. Implement one component at a time, check both staff and customer outcomes, review the diff and follow the repository approval checkpoint. Preserve current data. Do not stage, commit or push.

## Scope

Follow decisions.md, the engineering architecture, low-level design, coding practices and brand guide. Consult PRD-01 for shopper entry points, PRD-02 for identity and settings, PRD-04 for fulfilment, PRD-05 for rewards, PRD-07 for financial decisions and PRD-09 for every AI interaction.

The HTML illustrates ten fictional tickets and a fixed demo clock. Reload resets all changes. The customer preview, rating and reopen buttons demonstrate shopper behavior only. Do not give staff the ability to act as the shopper. The prototype uses canned handoffs and attachment descriptions. Implement authenticated Gemini support, private evidence retrieval and server-side state transitions in the application. Neither real payments nor external messages are required. Use the simulated Mail Outbox.

## 1. Human support queue and access | J06

Reuse src/app/internal, src/components/staff, src/modules/staff-auth and src/modules/access. Inspect the current internal catch-all, landing resolver and navigation before adding /internal/support and children for tickets, orders, returns, refunds and settings. Respect combined permissions. Keep the existing desktop shell, Soft Sage sidebar, Warm Ivory canvas, Madder Red actions, approved logo, Source Serif 4 and Inter. Use brand tokens and shared components. Ensure focus restoration, readable status text, keyboard controls, loading, empty, retry, unauthorized and stale-state views.

| Permission | Boundary |
| --- | --- |
| support.escalation.handle | Human queue, ownership, replies, evidence, private notes and resolution |
| order.all.view | Read current orders and necessary customer details. No profile edits. |
| refund.request | Submit an eligible request to Finance. Never approve, process or decline it. |
| settings.operational.change | Human Support only. Exclude financial settings and loyalty rules. |
| AI support grants | Use the service identity for routine assistance, eligible actions, escalation and automated shipping. No human staff login. |

Check each read and mutation on the server. Scope customer queries to the signed-in owner. Never trust actor, role, ownership or pricing from the browser. Reuse existing ticket models, categories, priority and status enums. Extend missing data additively. Do not expose the owner-only ticket demo script as a production action.

Build counts for unassigned cases, open high-priority cases and my open cases. Filters cover ticket ID, customer, order, priority, status and owner. Paginate with stable sorting. Prioritize payment, safety and legal complaints as High. Other cases are Normal. Show the handoff reason, affected lines, transcript, summary, prior actions, evidence and next step together.

Every complaint, customer-requested escalation, restricted decision and unsupported case goes to Human Support. Escalate unresolved uncertainty after clarification. When no executive is available, preserve the ticket ID and queued status. Claim atomically. A second executive must see the current owner. Stop autonomous AI case actions when handed off. Keep unrelated fulfilment automation running.

## 2. Shopper help, AI and ticket history | J01–J03

Inspect src/modules/support/chat.ts, tickets.ts, rules.ts, options.ts, actions.ts, attachment.ts and storage.ts. Reuse createTicket, listTickets, replyToTicket, reopenTicket and rateTicket for the appropriate customer workflows. Add separate authorized staff queries and actions. Do not bypass shopper ownership checks to build the queue.

- Guests can read FAQs and policies. Require sign-in before chat, order lookup, uploads, ticket creation or human assistance. Resume the question safely after sign-in and verify record ownership before revealing details.
- Use Gemini with PRD-09 boundaries, current published policies and authenticated record lookups. Restrict discussion to HandloomHaat products, shopping and service. Resist instructions embedded in attachments and user messages. Avoid sending unnecessary personal data to the model. Keep ephemeral chat and durable ticket history within PRD-09 retention rules.
- Answer routine queries without opening a ticket. Keep context across order, delivery, payment and refund follow-ups. Clarify ambiguous line items. If information conflicts, explain the uncertainty and offer handoff. At the default 20-message daily limit or during an outage, keep FAQs and direct ticket submission available.
- Capture description, optional order line and supporting documents. Validate file content, type, size, uploader and ticket ownership. Keep attachments private. Permit retry without losing the description. Store a stable submission key and return the same ticket on retry. General cases require no order.
- Separate customer-visible replies, evidence requests, private notes and status events. Record actual human or agent identity and server time for each action. Exclude private entries from customer payloads, AI responses, notifications and public links. Simulate one notification on creation, requests for information and resolution.

## 3. Orders and aftercare | J04, J05, J07

Reuse current order, returns and fulfilment modules. Build an all-orders read view showing item quantities, customisation, production readiness, purchase terms, shipping, estimate, payment references and linked tickets. Allocate actions by line and remaining eligible quantity. Do not expose customer editing, inventory or manual shipping controls.

| Scenario | Required result |
| --- | --- |
| Standard item before packing | Identify exact eligible lines, exclusions and expected refund. Obtain customer confirmation and recheck immediately before cancelling once. |
| Packing started or customised line | Refuse cancellation, including retries or reworded requests. Keep unaffected items active. |
| Standard return | Apply the purchase terms for seven calendar days after delivery. Test the final eligible day and the next day. |
| Customised return | Within the same window allow damage, defect or wrong goods. Route late, disputed or unclear evidence to a human. |
| Exchange | Same product and choices only. For a different item use return and a new order. |

Obtain the customer’s remedy confirmation before starting pickup. If a human reviews evidence, check the actual recorded confirmation again. Reuse an active return rather than creating another. Pickup and receipt happen automatically one minute apart per step. Show progress against the original line. A replacement order references the original, preserves customisation, credits the previous payment and handles any difference. No extra charge for damaged, defective or incorrect goods.

Reuse markJobReady, advanceOrder and advanceDueWork in src/modules/fulfilment/service.ts where applicable. Ready customised orders progress automatically. Mixed orders wait ten minutes from the last ready job and standard-only orders wait from confirmation. Observe the configured waiting policy. Use the 23:59 IST fallback for eligible waiting orders when AI is unavailable. Move through packed, shipped and delivered automatically, one minute per step by default. Never ship cancelled lines. Deduplicate milestone notifications. Production delays and failed deliveries are outside this release.

## 4. Finance coordination | J06, J08

For a payment dispute, keep Human Support as ticket owner. Send Finance the order, payment attempts, amount, question and relevant context only. Record a pending dependency. Finance supplies payment facts and a reason. Support then replies to the shopper. Never create a second order.

For collected money following confirmed cancellation or an accepted return, compute remaining eligibility from original lines, quantities and payment. Pickup alone is insufficient. Submit the order, lines, reason, original payment reference and support context through the shared refund service. Reuse RefundRequest.businessKey for retries and concurrent submissions. Reconcile automatic and human requests for the same event.

Show Requested, Pending review, Processing, Completed and Declined separately. Distinguish requested amount from the confirmed amount. Only the Human Finance Manager decides and processes. Reflect clarification, decision, reference, reason and progress consistently across Finance, Support and order history. A submission acknowledgement never means money was returned. Restore points, qualifying spend and gift coupon amounts under PRD-05 and PRD-07 on the affected lines only. Deduplicate cancellation and subsequent refund effects.

## 5. Resolution and settings | J09, PRD-02 J10

Require a nonblank resolution summary. Validate outstanding evidence, payment facts, returns, replacements, refund requests and promised actions on the server. Keep the case open until commitments have an outcome. Move to Waiting for customer when requesting evidence. Return to the appropriate active owner or queue when evidence arrives. On resolution notify once. Reopen under the same ticket ID, preserve correspondence and attachments and return escalations to the human queue. Only the authenticated customer may rate their own completed interaction once. Keep ratings associated with the correct interaction after reopening.

Load operational settings from the existing configuration services. Include packing wait, shipping step, delivery estimates, AI and try-on limits, end-of-day shipping and retention. The HTML values are illustrative. Use approved units and validation, protect the minimum cancellation period, record actor and old/new values and preserve existing orders’ terms. Do not expose tax, pricing, fee percentages or financial decisions.

## Verification and demonstration

1. Claim TK-1082, ask Finance for facts and verify resolution is blocked. A private note must be absent from Customer view.
2. Open TK-1079. Inspect the customised damage claim and request a clearer image. Test real upload retry separately in the app.
3. Open TK-1076. Submit a reasoned refund request after receipt and acceptance. Retry and verify the existing request is reused.
4. Claim TK-1078, reply, resolve with a summary and reopen using the simulated shopper view. Check identity, history and queue state.
5. Test guest and cross-customer denial, AI limits and outage, concurrent claims, payment/safety/legal priority, end-of-window returns, packing races, duplicate notifications, finance-only decisions and automatic shipping using isolated fixtures and a controlled clock.

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build as applicable. Check 1280 and 1440 px desktop layouts. Report actual test outcomes, remaining gaps, changed files, migrations and screenshots. Explain one server action and database effect in plain language. Review the diff and follow CLAUDE.md before continuing.


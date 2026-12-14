# HandloomHaat | Low-level design

Implementation proposal 1.0 · Based on confirmed Architecture.md v1.0 and the 15 December 2026 decisions

Use this document with Coding-Practices.md. The owner's decisions and PRD acceptance criteria govern behaviour. Business rules are stated in the PRDs; this document points to them and describes how to build them. Names, indexes, payload shapes and algorithms below are implementation proposals. Build only the requested component. All tables are created in the first migration (`decisions.md`, 15 December 2026). The repository has no application scaffold yet, so the examples describe contracts to implement.

## 1. Delivery map

| Priority | PRDs | Deliver in this order within the requested scope | Exit evidence |
| --- | --- | --- | --- |
| P0 | 02, 03, 04, 01, 07 | Identity and minimum roles, weavers, import and catalog, configuration, saved cart, checkout, history, staff editing and order list | A deployed Kanjeevaram silk purchase with measurements and a newly published product |
| P1 | 01, 03, 04, 06 | Colour ordering and AI preview, passport, maker stories, try-on, production, tracking | A mixed order waits for the final ready job and ships once |
| P2 | 01 | Wishlist, verified reviews and summaries, weave story, location, then stylist and image search | A recommendation opens a visible product and retains configuration requirements |
| P3 | 02, 05, 06, 07, 08 | Remaining roles, service cases, returns, finance, marketing, loyalty, analytics | A partial refund reconciles across customer history, support, finance and reporting |

Each phase owns its authorisation and tests. Earlier phases must work without querying future tables. P0 saves customisation snapshots. When production jobs launch, backfill outstanding customised items once using the unique order item key.

## 2. Request and module boundaries

Next.js App Router renders server components by default. Read services return small, serialisable view models. Route handlers serve external HTTP integrations, AI and binary responses. Server actions handle form mutations. Do not fetch an internal route from a server component when it can call the read service directly.

~~~text
src/app/(shop)/products/[slug]/page.tsx
src/app/(shop)/cart/actions.ts
src/app/staff/products/         src/app/artisan/jobs/        src/app/outbox/
src/app/api/ai/[feature]/route.ts
src/app/api/internal/tick/route.ts
src/modules/checkout/{contracts,service,repository,index}.ts
src/modules/pricing/{quote,allocate,tax}.ts
src/lib/{db,auth,storage,gemini,clock}.ts
prisma/{schema.prisma,migrations/,seed.ts}
scripts/import-catalog.ts       tests/{integration,e2e}/
~~~

The action parses unknown input with Zod, derives the actor from the correct session, authorises the action, calls one coordinator, maps errors and refreshes affected views after commit. The coordinator passes a transaction client to module services. Only the owning module changes its rows. Pure functions receive values, rates and time explicitly.

~~~ts
type Actor =
  | { kind: "shopper"; customerId: string }
  | { kind: "staff"; staffId: string }
  | { kind: "system"; capability: "tick" | "import" }
type ConfirmInput = {
  attemptId: string
  reference: string
  simulation?: { method: "UPI" | "CARD" | "NET_BANKING"; result: "SUCCESS" | "FAILURE" }
}
type Confirmation =
  | { kind: "confirmed"; orderId: string; invoiceNumber: string }
  | { kind: "review"; reason: "QUOTE_CHANGED" | "CART_CHANGED" }
  | { kind: "failed"; reference: string; retryable: true }
~~~

The simulator accepts only a method and simulated outcome for a positive amount. The reference identifies one submission. A transport retry reuses it. A deliberate payment retry uses a new reference. No payment credentials enter the application.

## 3. Data dictionary and constraints

Columns and keys are defined in `prisma/schema.prisma`, which wins where the field lists below differ.

Use UUID primary keys, timestamptz for instants, date for calendar dates, integer quantities and bigint paise. Expose money as decimal integer strings at JSON boundaries. Use validated, versioned JSONB only for snapshots and structured configuration. Use foreign keys for live relationships. Unique constraints below imply indexes. Add explicit indexes on referencing fields used for joins. Restrict deletion of referenced commercial records.

### Identity and platform

| Record | Fields and invariants |
| --- | --- |
| customer | emailKey unique across active and deactivated shoppers, displayName, birthDate, status, deactivatedAt, eraseAfter, cartVersion bigint default 0, communication preferences, aiConsentAt and tryOnConsentAt (empty until given, cleared when withdrawn) |
| staff_user | emailKey unique within staff, status, actorKind, optional weaverId. A non-login agent has no credential. Enforce the singleton administrator in the role assignment transaction |
| Auth tables | Separate account, session and verification tables per Better Auth instance. Map to the owning identity. Do not share sessions, cookies or reset flows |
| role, permission, staff_role, role_permission | Unique role and permission codes. Composite primary keys on both link tables. Evaluate union and scope on each action |
| address, measurement_profile | customerId, label, version, validated fields. Index customerId. Editing never updates copies already purchased |
| setting, audit_log, mail_message | Unique setting key with typed value and revision. Audit has actor, action, target, timestamp and redacted changes. Mail has unique eventKey, recipient, template, body, createdAt |

### Catalog and basket

| Record | Fields and invariants |
| --- | --- |
| weaver, portfolio_item | Unique weaver code, name, location, craft and story. Portfolio rows reference maker and ordered assets |
| category, collection, collection_product | Unique slugs. Unique collection and product pair. Preserve display order |
| product | Unique code and slug, categoryId, weaverId, name, description, weave, state, region, fabric, occasion, care, technique, materials, dimensions, process, status, memberOnly, eligibility flags, version |
| variant, product_image | Unique SKU, productId, colour, size, positive pricePaise, active. Images carry object key, alt text, position, optional variant and try-on designation |
| cart_line | customerId, variantId, configKey, configSnapshot, quantity > 0, firstPricePaise. Unique customer, variant and configKey |
| wishlist_item | Unique customer and product pair. Recheck visibility when opening or adding to cart |

Start with product indexes on (status, weave, state, fabric, id), (weaverId, status) and variant (productId, active, pricePaise). Measure actual filter combinations before adding more. No inventory or capacity counters.

### Commercial records

| Record | Fields and invariants |
| --- | --- |
| checkout_attempt | customerId, purpose, cartVersion, quoteJson, quoteHash, status, createdAt. An exchange uses a separate purpose and source reference |
| payment_attempt | checkoutAttemptId, unique reference, method, amountPaise, outcome, occurredAt. Partial unique index for one success per checkout |
| orders | customerId, unique checkoutAttemptId, purchasedCartVersion nullable for exchanges, confirmedAt, status, address and policy snapshots, giftWrap, giftMessage, hidePrices, promisedDate, nextDueAt, totalPaise. Unique customer and non-null purchasedCartVersion |
| order_item | orderId, lineNumber unique per order, sourceVariantId, maker and product snapshots, configuration, ordered and cancelled quantities, unit allocations. Bound cancelled quantity by ordered quantity |
| invoice, order_event | Unique orderId and invoice number on invoice, immutable billing and priced lines. Event has orderId, eventKey unique, actor, occurredAt, state change |
| production_job, earning_entry | Unique orderItemId per job, weaverId, dueDate, state, readyAt. Earnings carry maker, order line, amount, date and unique eventKey |
| return_request, exchange_link | Return has orderItemId, selected unit ordinals, reason, status and nextDueAt. Exchange links original units, replacement order, credit and unique request key |
| refund_request, refund_line, refund_attempt | Request has orderId, support reference, optional returnId, unique business key, status, reviewer, reason and timestamps. Lines identify original units and reserved funding shares. Attempts have unique reference, outcome and timestamp |

Index orders by (customerId, confirmedAt DESC, id), orders and returns by (status, nextDueAt), jobs by (weaverId, state, dueDate), refund requests by (status, createdAt), and events by (orderId, occurredAt). Store unit ordinals as stable positions from 1 to quantity. Serialize claims on the original item before checking overlapping units.

### Engagement and reporting

| Records | Key design |
| --- | --- |
| content_page, placement, campaign, offer, offer_redemption | Unique page slug, slot, audience, schedule, pause state, rule version, limits. `offer_product` and `offer_collection` list what an offer covers. Unique offer and order pair. Index campaign and effective dates |
| membership, points_entry | One membership per customer. Entries record signed change, kind, source lot, expiry, order item, qualifying spend delta and unique eventKey. Index member and expiry |
| gift_coupon, coupon_entry | Unique membership and issue year for Diwali, original expiry and value. Append signed entries with unique references |
| ticket, ticket_message, ticket_attachment, support_rating | Customer, conversation, optional order, priority, status, owner and timeline. Attachments reference private objects. One rating per eligible case |
| review, review_photo | Purchase line and customer, rating, text, visibility and timestamps. Link private photos. Index product and visible date |
| ai_usage, chat_conversation, chat_message | Unique customer and request key, IST date, bucket, reservation status and timestamp. Conversations have owner and feature. Unique sequence per conversation |
| weave_story, review_summary | Unique source key and revision for each result |
| funnel_event | Unique event ID, anonymous visitor ID, step, time and optional product/campaign references. Index step and time. No customer identity or message content |

## 4. Identity, catalog and configuration

Mount independent shopper and internal auth handlers. Select the instance from the surface. The Mail Outbox has an isolated sign-in surface and can only read simulated mail. Check PRD-02 role and record scope server-side. Keep AI actors non-interactive. Session lengths, sign-in pauses, link expiry and staff reset rules are in PRD-02 J01, J04 and J08.

For deactivation, lock the shopper before checking open orders, returns and refunds. End sessions, keep the email unique and set eraseAfter from the retention setting. Registration and deactivation messages and the effect on reviews are in PRD-02 J09.

**Import.** The owner-only CLI reads the PRD-03 weaver and SKU CSVs and image folder. Validate headers, positive prices, known makers, SKU uniqueness, group consistency, required attributes and file existence. Report row number and reason for every rejection. Upsert makers by code, products by code and variants by SKU. Never silently move a SKU to another product. Publish valid rows immediately. Use deterministic asset keys, remove unused staged uploads after failure and demonstrate a second run creates no duplicates. Seed data is listed in Architecture section 13.

**Discovery.** GET /products accepts weave, state, fabric, minPaise, maxPaise, query, sort and cursor. Apply all selected filters together. Match the price range on one active variant. Use a stable sort with ID as final tie-breaker. Share the visibility predicate across listing, detail, direct links, AI, wishlist, cart and checkout. Public DTOs exclude measurements and private records. A guest choosing Add to cart returns to the same product after login.

**Configuration.** Measurement fields, ranges and checks are in PRD-03 J07. Store integer quarter-inches. Parse exact decimal strings and reject unsupported increments before conversion. Removing stitching clears only stitching fields. Returning to a standard shade removes custom colour charges and delay. Compute configKey from a canonical representation of selected options, measurements, profile identity when supplied, shade and instructions. Copy actual values. Merge only exact matches. Lock the shopper, update the cart and increment cartVersion together.

## 5. Interface contracts

Names below denote typed server actions unless an HTTP method is shown. The caller supplies no role, customer identity, trusted amount or approval state.

| Entry point | Input → result | Authority and side effect |
| --- | --- | --- |
| register | email, password, name, birthDate → session or field errors | Guest. Creates a shopper account |
| signIn / signOut | email, password → session | Separate shopper, staff and outbox handlers |
| requestPasswordReset / resetPassword | email, then token and new password → receipt | Shopper only. Writes the link to the Mail Outbox. Staff links are triggered by the Access Administrator |
| updatePreferences | communication and consent choices → saved values | Current shopper |
| deactivateAccount | current password, confirmation → signed out | Current shopper. Guards in section 4 |
| updateSetting | key, value, expectedRevision → revision | The role that owns the setting (PRD-02 J10). Record audit |
| GET /staff/orders | filters, cursor → order list | Permitted staff projection |
| saveProduct / saveWeaver | id?, expectedVersion?, validated form → id, version | Corresponding staff permission. Reject stale edits. Invalidate listing, detail and maker views |
| addCartLine / changeQuantity | variantId, options, quantity or lineId, quantity, expectedVersion → cart | Current shopper. Reject foreign line, unavailable product or stale cart |
| reviewCheckout | cartVersion, address IDs, benefit selections, gift choices → attemptId, priced quote | Copy owned addresses, current rules and promise |
| confirmCheckout | ConfirmInput → Confirmation | Current owner. Execute section 7 |
| GET /orders/[id] and GET /api/orders/[id]/invoice | id → timeline or priced download | Owner or permitted staff projection. Gift wrapping never hides the buyer invoice |
| markReady | jobId → job and order state | Assigned maker or authorised manager. Set readyAt once |
| confirmCancellation / requestReturn | orderId, line selections, reason, requestKey → case reference | Require current confirmation and eligible units |
| decideRefund | requestId, decision, reason, expectedVersion → status | Human Finance Manager alone. Server calculates amount |
| POST /api/internal/tick | scheduler request → processed, deferred, failed counts | Scheduler only. Execute due work |
| POST /api/ai/[feature] | requestKey and feature-specific payload → typed result or image | Validate feature, permission, consent and quota |
| openTicket / replyToTicket | conversationId or ticketId, text, attachment IDs → timeline | Owner or assigned support scope. Record actor |
| saveCampaign / adjustPoints | versioned form or member, signed adjustment, reason, key → receipt | Matching marketing permission. Record audit or ledger entry |
| GET /staff/reports | period and allowed filters → aggregate view | Business Owner. Use section 10 |

For HTTP use 400 invalid input, 401 missing session, 403 missing permission, 404 absent or out-of-scope object, 409 stale version, 429 quota and 503 provider unavailable. Actions return equivalent discriminated results with field errors and a correlation ID. Simulated payment failure is a normal business outcome.

## 6. Pricing and allocations

Use one pure quote function for product estimates, cart and checkout. Invoices read the confirmed snapshot. For non-negative base paise B and basis points R, round half up to whole rupees with integer division, ((B × R + 500000) div 1000000) × 100 paise. Snapshot configured rates and setting revisions. Never round a displayed amount back into the calculation.

1. Per unit add stitching max(79900 paise, rounded 10% of base) if selected and rounded 25% of base for custom colour. No flat evaluation override.
2. Evaluate eligible offers against product amounts only. Choose one highest saving for the order. Use a stable offer ID tie-break as a proposed default. Allocate only to eligible products.
3. Redeem available unexpired points against undiscounted product amounts only. Then apply gift value to remaining undiscounted products and their eligible fees. A discounted unit takes neither.
4. Record each unit's base, extras, discount, points, coupon, exchange credit and simulator payment. Total before funding equals base plus extras less discount. Funding shares must exactly exhaust that amount. Delivery is free. Gift wrapping adds no charge. Extract included GST using rate / (100 + rate) on the tax base defined in PRD-07 section 4, rounded half up to the nearest rupee. Calculate it on the order total, then share it across lines by step 5. Show the tax base on the invoice.
5. Split shared values proportionally using integer floors, then distribute residual paise by descending fractional remainder, line number and unit ordinal. Never exceed a unit’s remaining capacity. Apply this separately for each benefit and keep the original funding references.
6. Promise the maximum active line lead time. Default days are 5 + 7 for stitching + 15 for colour, using calendar dates in Asia/Kolkata.

| Example | Expected |
| --- | --- |
| ₹7,990 stitched, ₹8,000 stitched | Fees ₹799 and ₹800 respectively. ₹7,991 still rounds to ₹799 |
| ₹4,000 with both options | ₹4,000 + ₹799 + ₹1,000 = ₹5,799, 27 days |
| Two identical stitched units at ₹4,000 base | ₹9,598 with a single configuration, 12 days |
| ₹5,000 less 10% and ₹3,000 using 200 points | ₹7,300 payable |
| ₹118 inclusive at 18%, no benefits | ₹18 included, ₹118 payable |
| ₹1,000 inclusive at 18%, ₹100 paid in points | ₹153 included, ₹900 payable |

## 7. Checkout transaction

~~~mermaid
sequenceDiagram
    participant C as Shopper
    participant S as Checkout
    participant D as PostgreSQL
    C->>S: Review cart and benefits
    S->>D: Save quote and cart version
    S-->>C: Show final quote
    C->>S: Confirm attempt and reference
    S->>D: Lock and compare current records
    alt Already committed
        S-->>C: Return existing order
    else Material change
        S-->>C: Request fresh review
    else Failed simulation
        S->>D: Commit failed attempt only
        S-->>C: Keep cart and allow retry
    else Success or zero due
        S->>D: Commit order, invoice and related effects
        S-->>C: Show order
    end
~~~

1. Start a short transaction. Lock the shopper/cart owner, owned attempt, applicable catalog and rule versions, membership, coupons and offers in consistent key order across writers. Use serializable isolation with bounded retries for conflicts. No network calls inside.
2. Return an existing owned order before checking the cleared cart. A reused payment reference must match its attempt and original input. For the same failed reference return its recorded outcome. Reject mismatched reuse.
3. Rebuild the full quote including configuration, quantities, address values, availability, dates, settings and funding. Compare canonical values without transient timestamps. Require fresh review even for an equal total if any relevant field changes.
4. For positive due run the local simulator. Persist a failure by returning a normal result from the transaction. Throwing here would undo the failure record. Skip payment entirely at zero due.
5. On success write order, frozen items, payment if due, uniquely numbered invoice, jobs for custom lines when enabled, spending entries, offer use, order event and one simulated confirmation. Clear only purchased lines, advance cart version and mark the attempt confirmed. All commit together.
6. On a connection loss after commit, re-read the owned attempt before retrying. Two attempts against the same cart cannot both succeed. Do not convert a generic uniqueness failure into a successful order without matching owner and attempt.

## 8. Fulfilment, support and finance

| Transition | Guard | Atomic effect |
| --- | --- | --- |
| Placed → Packed | Active lines remain and packing time has arrived | Lock order then lines. Freeze parcel contents, emit milestone, schedule shipment |
| Packed → Shipped → Delivered | Expected state and due time, one minute each by default | One message per milestone. On delivery post qualifying earnings and spend once |
| Placed → partly cancelled or Cancelled | Recheck selected standard units before packing | Keep order placed while active lines remain. Restore eligible points once and open refund |
| Return requested → Picked up → Received | Eligible return, one minute per step | Require receipt and acceptance before refund review |
| Requested → Pending review → Processing | Human Finance Manager approves a valid balance | Reserve units and amounts, save decision and reference |
| Processing → Completed or Pending review | Confirmed simulation success or failure | Success posts once. Failure records attempt and releases reservations for review |

**Packing.** Waiting times and start rules are in PRD-04 J05. Save one job per customised line, due on the order promise date. Repeated ready calls cannot reset the timer. Record the AI Customer Support Agent as the initiating actor without requiring a model call.

**Timer.** Supabase Cron invokes advanceDueWork every minute. Query indexed due records oldest first, with ID tie-breaks. Claim each transition in a short transaction, recheck state and time, update and append the unique milestone message. Derive overdue next steps from scheduled dates to catch up. Leave a failed step due, skip it for the remainder of that run and continue other work. An authorised order read may refresh only that order. Include expiry, reminders and Diwali in the global worker. Use an injected clock locally.

**Support.** Save chat messages server-side with ordered sequence numbers. Link the transcript to the ticket on escalation. Require a confirmation UI before effecting a cancellation or return. Priority, routing and return eligibility are in PRD-06.

**Refund.** Lock the original order, affected items and requests in stable order. Recalculate at approval from original unit shares less completed, reserved and exchanged units. Cap each source separately. Include fees for damaged, defective or wrong items. Return simulator money to its original method and coupon value to the original coupon without extending expiry. Never pay points in cash. Decline with a reason or request clarification without moving funds. Expose the same reference in every view.

**Example.** Two ₹1,000 items share 100 redeemed points. Each carries ₹950 cash and 50 points. Cancel one before packing. Restore its 50 unexpired points now and request ₹950. Successful refund posts ₹950 and no further points. A replay produces no new ledger entries. For an accepted return instead, restore points at completed refund. Key each restoration by original redemption lot, item and unit, independent of trigger.

**Exchange.** Reserve original units against concurrent refund. Use a separate checkout attempt, same product and choices, original credit and unique exchange link. Collect only a positive difference. Route surplus to Finance. A failed payment keeps the same exchange claim retryable without consuming credit twice.

## 9. Marketing, loyalty and AI

Check campaign windows, pause state, audience and discounted-product exclusions at display and confirmation. Earning, redemption, expiry, tiers, reversals and the Diwali coupon follow PRD-05. To build them: credit on delivery once, spend the oldest expiring lots first, expire only unused lots, send one reminder per lot, and reconcile grants, redemptions, restorations, reversals, adjustments and expiry.

| Capability | Inputs and handling | Result |
| --- | --- | --- |
| Support and stylist | Authenticated conversation and allowed server tools | Save transcript, validate actions. A new stylist conversation has no earlier context |
| Image search | Temporary image → validated descriptors | Search visible catalog, return real IDs |
| Colour preview | A shade the product comes in uses its own photos. Otherwise reserve quota and generate on request. Behaviour and wording are in PRD-01 J08 | Return the image to the browser and store nothing. On failure still permit ordering |
| Try-on | Signed-in adult by date of birth, consent, eligible image and selected shade | Stream result without persistence, including no logging or chat attachment |
| Weave story and review summary | Regenerate on weave/state edits or review changes respectively | Save only if source revision remains current. Guests may read |

Reserve one daily allowance atomically by owner, IST date and request key. Which features share which daily limit is in Architecture section 9. Commit the reservation before Gemini, call outside the transaction with store: false, validate the result and settle or release once. Retries must not double count. Return “AI is not available right now” on provider failure. Verify recolouring with a real approved fixture before claiming support.

Validate one JPEG, PNG or WebP up to 3 MB per upload, or one support PDF up to 3 MB. Bound decoded size and response encoding. Use public storage for published catalog assets, private access for review photos and support attachments. Remove partially uploaded objects on failure.

## 10. Read models and acceptance evidence

Use IST half-open date intervals converted to UTC. Aggregate each fact at its own grain before joining. Never multiply order revenue by joining raw items, payments and refunds together. Group booked sales by confirmation date using frozen payable totals including zero orders. Divide by distinct orders for AOV, handling zero count. Report cancellations by affected value and distinct order, refunds by completion period, net collections by simulator receipts less completed monetary refunds and coupon redemption separately. Use first-ever purchase for buyer classification. Use purchase-time maker, weave, campaign and product snapshots. Keep today's live anonymous funnel separate. Exclude chat text.

| Test ID | Setup and action | Assert |
| --- | --- | --- |
| ID-01 | Shopper and staff logged in together, revoke one role | Correct session remains, permission change effective on next action |
| CAT-01 | Import twice with one bad row | Report the row, valid products visible, counts stable |
| CART-01 | Copy two profiles, edit one, reload | Two lines, unchanged measurements, persisted prices |
| PAY-01 | Two tabs confirm the same version using different references | One order, invoice, debit and confirmation |
| PAY-02 | Fail, retry, then repeat success | Failure trace retained, cart cleared once |
| PAY-03 | Change address with identical price, then submit a fresh zero-due quote | Review required first, then ₹0 invoice and no simulated charge |
| JOB-01 | Run overlapping ticks across the midnight mixed-order case | No early packing, one milestone per state |
| FIN-01 | Race approvals, fail one attempt and retry | No excess refund or double restoration |
| AI-01 | Provider failure and simultaneous last-quota calls | One release, no overspend |
| ACC-01 | Shopper B opens shopper A's order and invoice by changing the ID | Not found, no data returned |
| CART-02 | Check out with an empty cart, from the page and by calling the action | Blocked, no checkout attempt or order |
| BI-01 | Book ₹2,000 and ₹4,000 then refund ₹500 next month | Original booked ₹6,000, AOV ₹3,000, refund in later period |

These are planned checks. Record actual results when implementing each component.

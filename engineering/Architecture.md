# HandloomHaat | Architecture

**v1.0 · 15 December 2026 · Confirmed**

## 1. Purpose and scope

This document says how HandloomHaat is put together: the parts, what each one owns, and how a click reaches the database. It is based on PRD-01 to PRD-08, `decisions.md`, the Evaluation 1 brief and `PLAN.md`. Where they differ, decisions and PRDs win.

Column types, indexes, routes and sample inputs belong in the design document. Colours and layouts belong in the brand and style guides.

It describes the whole PRD scope so that nothing has to be redesigned later. It does not mean everything is built before 18 December. Section 14 gives the order.

## 2. The system in one picture

```mermaid
flowchart LR
    B["Browser<br/>shopper, staff, artisan, outbox"]
    subgraph V["Vercel"]
        N["Next.js app<br/>pages, server actions, API routes"]
    end
    subgraph S["Supabase"]
        DB[("PostgreSQL")]
        F["File storage<br/>public and private buckets"]
        C["Cron<br/>every minute"]
    end
    G["Google Gemini"]
    O["OpenStreetMap<br/>location lookup"]

    B -->|HTTPS| N
    N -->|Prisma| DB
    N --> F
    N -->|"store: false"| G
    N --> O
    C -->|"tick, with a secret"| N
    B -->|"public images only"| F
```

It is one application and one database. There are no separate services to deploy or explain.

The payment and delivery simulators are ordinary server code inside the app. Email is simulated by saving each message to a table that only the Mail Outbox login can read.

## 3. Stack

| Choice | Why | Trade-off |
| --- | --- | --- |
| Next.js (App Router), TypeScript strict | Pages and server code in one project | Server and browser code must be kept clearly apart |
| Tailwind CSS | Fast, consistent, responsive styling | Long class lists, so shared components matter |
| PostgreSQL on Supabase | Real relational database, with file storage and a per-minute scheduler | Free projects pause after a week of low activity |
| Prisma 7 | Typed queries and repeatable migrations | A few rules need hand-written SQL |
| Better Auth | Database sessions, so access can be withdrawn at once | Two separate account systems need care (section 7) |
| Zod | One set of validation rules for browser and server | A new dependency |
| Supabase Storage | The app's disk on Vercel cannot keep uploads | A second Supabase key to protect |
| Google Gemini | All AI features, as decided | Cost per call, and outages |
| Vercel | Simple deployment with preview links | Free plan limits (below) |
| Vitest and Playwright | Unit tests for money rules, browser tests for journeys | Time to write them |

Exact versions are pinned after a first deployment shows that Node, Next.js, Prisma 7, Better Auth and migrations work together.

Supabase is used only as a database, file store and timer. The browser never talks to the database. Supabase's automatic Data API is switched off, and Supabase Auth is not used.

**Vercel limits that shape the design**

- Scheduled jobs on the free plan run [at most once a day](https://vercel.com/docs/cron-jobs/usage-and-pricing). The minute timer therefore comes from [Supabase Cron](https://supabase.com/docs/guides/database/extensions/pgcron).
- A request or response is limited to [4.5 MB](https://vercel.com/docs/functions/limitations). Photos are shrunk in the browser before upload.

## 4. Layers and code layout

Every request goes the same way.

1. **Page or component** shows data and collects input. It holds no business rules.
2. **Server action or API route** finds out who is asking, checks permission and validates the input.
3. **Domain service** applies the business rules.
4. **Database**, through Prisma, only from server code.

```text
src/app/            (shop)/  staff/  artisan/  outbox/  api/
src/modules/        accounts/ access/ catalog/ weavers/ cart/ pricing/
                    checkout/ payments/ orders/ fulfilment/ returns/ finance/
                    marketing/ loyalty/ support/ ai/ notifications/ analytics/ platform/

src/lib/            db, auth, gemini, storage, money
prisma/             schema, migrations, seed
scripts/            bulk upload, first administrator
```

Server actions handle forms. API routes handle AI calls, file downloads and the timer.

**Five rules**

1. The server never trusts a price, total, role or user ID from the browser.
2. All money is stored as whole paise. All price maths lives in `pricing/`.
3. Every staff action calls the same permission check. Hiding a button is not security.
4. All Gemini calls go through one file, which always sends `store: false`.
5. All dates shown and all "days" counted use Indian Standard Time.

## 5. Modules

| Module | Owns | PRD |
| --- | --- | --- |
| accounts, access | Shopper profiles and sessions. Internal identities, roles and permission checks | 02 |
| platform | Settings, audit history and the timer | 02 |
| catalog, weavers | Catalog owns search, products and bulk imports. Weavers owns profiles, portfolios, passport source data and earnings | 03, 04 |
| cart, pricing | Cart and wishlist. Pricing owns quotes, allocations and tax calculations | 01, 05, 07 |
| checkout, payments | Checkout coordinates confirmation. Payments records each simulated attempt | 01, 07 |
| orders, fulfilment | Orders owns immutable purchase details and lifecycle. Fulfilment owns production jobs, packing and delivery | 01, 04 |
| returns, finance | Returns owns cancellations, returns and exchanges. Finance owns invoices, refund decisions and reconciliation | 06, 07 |
| marketing, loyalty | Content, campaigns and offers. Membership, points and gift balances | 05 |
| support, ai | Tickets and escalation. Gemini gateway, validated tools, usage and generated content | 01, 06 |
| notifications, analytics | Simulated mail and delivery history. Read-only reports and visitor funnel | 02, 05, 08 |

These modules run in one process per request. Only the owning module writes its records. Coordinators pass one database transaction to participating services. Scheduled jobs use the same domain operations as interactive requests. Reporting reads committed facts through dedicated queries.

## 6. Data model

### How the main tables connect

```mermaid
erDiagram
    weaver ||--o{ product : makes
    product ||--|{ variant : "sold as"
    product ||--o{ product_image : shows
    customer ||--o{ cart_line : has
    variant ||--o{ cart_line : "chosen in"
    customer ||--o{ orders : places
    checkout_attempt ||--o| orders : "creates at most one"
    orders ||--|{ order_item : contains
    customer ||--o{ checkout_attempt : starts
    checkout_attempt ||--o{ payment_attempt : records
    orders ||--o{ refund_request : concerns
    refund_request ||--o{ refund_attempt : retries
    refund_request ||--|{ refund_line : contains
    order_item ||--o{ refund_line : allocates
    order_item ||--o{ exchange_link : replaces
    orders ||--o{ exchange_link : replacement
    orders ||--|| invoice : "billed by"
    order_item ||--o| production_job : "may need"
    weaver ||--o{ production_job : "works on"
    order_item ||--o{ return_request : "may have"
    return_request |o--o| refund_request : "may raise"
```

### All tables by area

| Area | Tables |
| --- | --- |
| Shoppers | `customer`, `address`, `measurement_profile`, plus the sign-in library's session, account and token tables |
| Internal accounts | `staff_user` with its own session, account and token tables, `role`, `permission`, `role_permission`, `staff_role` |
| Platform | `setting`, `audit_log`, `mail_message` |
| Catalog | `category`, `collection`, `collection_product`, `weaver`, `portfolio_item`, `product`, `variant`, `product_image` |
| Shopping and orders | `cart_line`, `wishlist_item`, `checkout_attempt`, `payment_attempt`, `orders`, `order_item`, `order_event`, `invoice`, `production_job`, `earning_entry` |
| After the sale | `return_request`, `refund_request`, `refund_line`, `refund_attempt`, `exchange_link`, `ticket`, `ticket_message`, `ticket_attachment`, `support_rating`, `review`, `review_photo` |
| Marketing | `content_page`, `placement`, `campaign`, `offer`, `offer_product`, `offer_collection`, `offer_redemption`, `membership`, `points_entry`, `gift_coupon`, `coupon_entry` |
| AI and reports | `ai_usage`, `chat_conversation`, `chat_message`, `weave_story`, `review_summary`, `funnel_event` |

There are no stock or capacity tables. Ready items never run out and weavers have unlimited capacity.

### Choices that matter

- **Snapshots.** `order_item` copies the name, price, weave, state, fabric, weaver, customisation, measurements and passport details. Later edits never change an old order.
- **Cart lines.** A line is one variant with one configuration. Plain items merge into one line. Different colours or measurements stay separate. The line remembers the price first seen, so a change can be flagged.
- **Measurements.** A saved profile is copied into the cart line, then into the order. Editing the profile changes neither.
- **Ledgers.** Points and coupon balances are sums of entries that are only ever added. Unique business references prevent duplicate entries. Section 17 defines the allocation rules.
- **Derived values.** Tier and tier progress are calculated from this calendar year's qualifying delivered spend net of reversals. There is no 1 January reset job to fail.
- **Separate states.** Payment, shipping, production, return and refund each have their own status.
- **Cached AI text.** `weave_story` and `review_summary` save the generated text. It is regenerated when its inputs change (section 19).
- **Settings.** Rates, waits, delivery days and limits are rows in `setting`. An order stores the values used, so a change affects new orders only.

## 7. Accounts and access

**Two separate populations.** Shoppers and internal users have separate tables, sessions, cookies and sign-in pages. The Mail Outbox signs in on its own page and can do one thing: read `mail_message`.

| | Shoppers | Internal users |
| --- | --- | --- |
| Session length | Up to 30 days | Ends after 30 idle minutes, or 8 hours |
| Password reset | Self-service link to the outbox | Only through the Access Administrator |

The Access Administrator has no reset in the app. A database engineer handles it.

**Permissions.** A role is a set of named permissions, such as `product.publish`. A person's access is the union of their roles. Default roles are seeded and custom roles are rows. Permissions are read from the database on each request, so removing one applies on the next action.

**Record ownership.** Queries for a shopper's data always include the signed-in ID. Another person's order gives "not found". An artisan sees only their own jobs.

**AI agents** are internal actors with no password and no sign-in. They hold a small permission set and can never hold a refund approval.

**Account deactivation.** Accounts are deactivated, never deleted. Section 20 covers shoppers.

**Sign-in safety.** Passwords are salted hashes, common ones are refused, and 10 failures pause the account for 15 minutes. Links work once and last 30 minutes. The last three rules need custom code around the library.

## 8. Key flows

### Price

One function calculates every price, for the product page, cart, checkout and invoice.

1. Base price of the variant.
2. Stitching: the higher of ₹799 and 10% of base, per stitched saree.
3. Custom colour: 25% of base.
4. The single largest eligible discount per order, on the product price only.
5. Points, on undiscounted product prices only.
6. Gift coupon on eligible undiscounted lines only, treated as payment.
7. GST is the part already inside the price: tax-inclusive amount × rate / (100 + rate). The rate is a setting, 18% by default. Keep coupon payment separate from discount. See section 17.

Percentages are rounded to the nearest rupee. Delivery is free. The estimate is 5 days, plus 7 for stitching, plus 15 for custom colour. An order ships as one parcel, so its promise is the longest of its lines.

### Checkout

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant P as Payment simulator
    participant D as Database

    B->>S: Review my cart
    S->>D: Read cart, prices, offers and settings
    S->>D: Save a checkout attempt with a unique ID and quote
    S-->>B: Final total
    B->>S: Pay, sending attempt ID, method and success or failure
    S->>D: Check ownership and return any existing order
    S->>S: Compare full quote and request review if changed
    S->>D: Begin transaction and revalidate under lock
    S->>P: Simulate locally or skip for zero due
    alt Failure
        P-->>S: Failed
        S->>D: Commit failed attempt only
        S-->>B: Cart kept, try again
    else Success
        P-->>S: Paid
        S->>D: Commit order and all related records
        S-->>B: Order confirmed
    end
```

The single transaction creates the order, items, successful payment attempt if due, invoice and production jobs. It spends points and coupons, saves the confirmation message and clears the bought cart lines. If any part fails, none of it happens.

Every order has a checkout attempt, including an exchange and an order with nothing to pay. `orders.checkout_attempt_id` is required and unique. A double click or a replay returns the existing order. When nothing is payable, the simulator is skipped.

### Order life

```mermaid
stateDiagram-v2
    [*] --> Placed
    Placed --> Packed : wait is over
    Placed --> Cancelled : all lines cancelled
    Packed --> Shipped : one minute
    Shipped --> Delivered : one minute
```

| Order | Packing starts |
| --- | --- |
| No customisation | 10 minutes after confirmation |
| Only customised | When every job is marked ready |
| Mixed | 10 minutes after the last job is marked ready |

For customised orders, "Being made" is shown until the jobs are ready. Marking the last job ready makes the server start the flow and record it under the AI Customer Support Agent. This is a fixed rule in code. No language model decides it. The 23:59 IST recovery run starts only eligible orders. A mixed order ready at 23:55 must wait until at least 00:05 the next day.

### The timer

One function, `advanceDueWork`, moves everything that is due: shipping steps, return pickup and receipt, points expiry and reminders, and Diwali coupons.

Supabase Cron invokes the protected worker every minute. A local script invokes it in development. Order reads normally query committed state. If a transition is overdue, a bounded fallback may advance only that authorised order through the same guarded operation. Global jobs never depend on page visits. See section 18.

### Cancel, return and refund

1. Show eligible quantities and the calculated amount. Require explicit confirmation. Customised items cannot be cancelled.
2. Lock the order and selected lines, recheck eligibility and stop if packing won the race. Exclude cancelled quantities from shipping. Cancel the whole order only when no active lines remain.
3. A cancellation restores eligible points immediately and raises a refund request. For returns, simulate pickup and receipt one minute apart following the initial one-minute wait. Require receipt and acceptance before requesting a refund.
4. Finance calculates the remaining entitlement. Only the Human Finance Manager may approve, decline with a reason or request clarification. Record reviewer, time, decision and reason.
5. Move from requested to pending review, then processing on approval. Reserve quantities and amounts atomically. Money goes back to the payment method used, and gift coupon value goes back to the coupon. Only confirmed success completes a refund. On failure record the attempt, release its reservation and return to review. Reuse the request reference across retries. Show the same status in support, finance and order history.
6. Apply section 17 adjustments and send each notification once.

An exchange creates a same-product replacement order with the original choices, through its own checkout attempt. Link each replacement to the original item, quantity and applied credit. Reuse the link on retry, collect only a positive difference and route any refundable surplus to finance. Prevent both refund and exchange credit for the same quantity.

## 9. AI features

| Feature | How it works | Who | Limit |
| --- | --- | --- | --- |
| Support chat | Gemini with a fixed list of server tools | Signed in | Shared 20 a day |
| Stylist | Gemini with catalog search as its tool | Signed in | Shared 20 a day |
| Image search | Gemini describes the picture, then a normal catalog query | Signed in | Shared 20 a day |
| Try-on | Photo and saree image sent to Gemini | Signed in, 18+, consent | 5 a day |
| Colour preview | Gemini recolours the product photo when the product does not come in that shade | Signed in | Shared 20 a day |
| Weave story, review summary | Generated on the server and saved | Everyone reads | Not per visitor |

**Safety rules**

- A tool takes the customer's ID from the session, never from the model.
- The model cannot calculate money, approve a refund or change access.
- A cancellation or return needs the customer to press a confirm button. Chat text alone does nothing.
- Uploads, reviews and messages are treated as data, never as instructions.
- A daily allowance is reserved before the call and returned if it fails.
- On failure the page shows "AI is not available right now" and carries on.

**Try-on privacy.** The photo is held in the browser's memory and shrunk there. It passes through the server to Gemini and the result comes straight back. Neither is written to the database, storage or logs. Google may still keep abuse-monitoring logs for a limited time, and the consent notice says so.

The proof of concept used `gemini-nano-banana-3`. Model names are settings in code, so they can be changed in one place.

**Colour preview.** If the product already comes in the chosen colour, its own photos are shown with no AI call. Otherwise Gemini recolours the product photo, keeping the weave and pattern, and the result is labelled as an AI-generated illustration. It carries the disclaimer required by PRD-01 J08. Previews are not saved. The picture stays in the browser while the page is open, so it is generated only when the shopper presses the preview button, and each one uses the daily allowance. No shopper photo is involved. If it fails, the colour can still be ordered. Recolouring has not been tested yet.

The custom shade taken from a reference image is read in the browser, so it needs no AI call.

## 10. Files and images

| Bucket | Holds | Access |
| --- | --- | --- |
| Public | Product, weaver and content images | Anyone |
| Private | Review photos, support attachments | Short-lived link after a permission check |

Upload limits for this build are 3 MB per image (JPEG, PNG or WebP) and 3 MB per support PDF, one file per request. Validate actual format, decoded dimensions and size on the server. Resize images before transfer and bound the complete response including encoding overhead. Re-encode oversized generated images in memory or return a retryable error. Remove a partly uploaded file if the upload fails. Try-on images are never stored.

The bulk upload script reads the CSV files and image folder on the owner's computer, checks each row, and updates by product code and SKU.

## 11. Security and privacy

- Secrets live in `.env` locally and in the Vercel dashboard. Only names are committed.
- No secret is sent to the browser.
- The timer route needs its own secret and can only advance work already due.
- "Use my location" sends coordinates to OpenStreetMap only after the browser asks permission. The result is editable.
- The visitor funnel stores a random cookie ID, never a name or email.
- Reports expose authorised aggregates with filters and breakdowns. Section 21 defines the reporting rules.
- Changes to accounts, roles and settings are added to `audit_log` and never edited.
- No real payment details are asked for or stored.

## 12. Environments and deployment

| | Development | Production |
| --- | --- | --- |
| App | Laptop | Vercel production |
| Database and files | Supabase project `dev` | Supabase project `prod` |
| Timer | Run by script | Supabase Cron |

Both run in the Mumbai region. Preview deployments use the development database, never production.

The app connects through Supabase's connection pooler (`DATABASE_URL`). Migrations use a separate connection (`DIRECT_URL`). Migrations are applied to production on purpose, not on every build.

## 13. Quality and testing

The targets are those in `CLAUDE.md` until an NFR document replaces them.

| Check | Covers |
| --- | --- |
| Unit tests | Price, tax, stitching boundary, measurements, delivery days, eligibility |
| Integration tests | Checkout transaction, duplicate payment, failed payment, permissions |
| Browser tests | Filter to Kanjeevaram silk, buy with stitching, add a product |
| Manual | Three screen widths, keyboard checkout, contrast, Lighthouse |

Listing pages are paginated and images resized, so 100 or more products stay fast. Every screen has loading, empty, error and success states. Server errors are logged without personal data.

### Release checks

- Load at least 100 complete products across six or more weaves, with 10 fictional weavers. Exercise weave, state, fabric and price filters separately and together.
- Seed history for the demo: sample orders and visits for the last 60 days, plus sample reviews, tickets and loyalty activity as those features are built.
- On the deployed site in a private window, register, sign in, filter to Kanjeevaram silk, add stitching, validate measurements, reload the cart, fail payment, retry and inspect the saved order measurements and invoice. Check the stitching charge above and below ₹7,990.
- Add and edit a product as Catalog Manager and verify immediate storefront visibility. Test staff and shopper session separation, revocation, role changes and artisan job scope.
- Race two checkouts against one balance, retry a successful payment, change a quote without changing its total, and run zero-payable checkout. Verify one set of effects per purchase.
- Race cancellation against packing, run the timer twice at once, cross midnight with a mixed order and catch up after missed runs. Test partial returns, failed refund retries, overlapping approvals and cancellation followed by refund.
- Test invalid uploads, provider failure, quota release, stale AI summaries, account deactivation and report reconciliation. Run each feature’s tests before enabling it.
- Rehearse the six-minute live demo with prepared shopper and admin accounts, database evidence, prompt logs and a recovery plan.

## 14. Build order

Deploy and verify each priority before moving on. All tables are created in the first migration and changed later only if needed.

| Priority | Deliverable |
| --- | --- |
| P0 · Evaluation minimum | Sign-up and login, bulk upload, database catalog, seed data and filters, product details including maker and origin, persistent cart, stitching and measurements, simulated checkout, order history, basic staff access, product and weaver editing, staff order list |
| P1 · Differentiation | Custom colour ordering and preview, craft passport, weaver pages and stories, try-on, production jobs and marking work ready, automatic fulfilment and tracking |
| P2 · Store experience | Wishlist, reviews, AI review summaries, weave story, location, then the personal stylist and image search |
| P3 · Business operations | Remaining roles, returns, finance, support, loyalty, marketing, reporting and funnel |

The priority of custom colour ordering may change. Enable required permissions with each feature. Document incomplete scope in the README.

## 15. Changes from `PLAN.md`

| `PLAN.md` says | Now |
| --- | --- |
| Recheck and update stock at payment | No stock in this release |
| Build sold-out states | Not built |
| Admin advances packed, shipped, delivered | Automatic. Staff only mark custom work ready |
| Flat ₹799 stitching | ₹799 or 10%, whichever is higher |
| Documents in `docs/` | PRDs in `product/`, engineering documents in `engineering/` |

The demo step "update delivery" becomes "mark the custom item ready and watch it ship". Shorten the waits in settings before the demo.

## 16. Architecture choices

Confirmed by the owner on 15 December 2026.

| Topic | Choice |
| --- | --- |
| Hosting | Supabase for PostgreSQL, file storage and the timer. Vercel for the app. |
| Sign-in | Two Better Auth setups with separate tables, cookie names and routes. Test them together in the sign-in component. If they cannot be kept apart, revisit the choice. |
| Colour preview | The product's own photos if it comes in that colour, otherwise an AI-generated illustration. The same shade is passed to try-on. |
| Stitching | ₹799 or 10% of the saree price, whichever is higher. |
| Gift coupon | On an item without a discount, the coupon can pay the product, stitching and colour charges, after points. It is never used on discounted items. |
| Refunds | Returned to how it was paid. Coupon value goes back to the coupon and keeps its original expiry. It is never paid as cash. |

## 17. Money and ledger integrity

### Confirming an order

A checkout attempt is tied to one shopper, one version of the cart and one saved quote. If items, quantities, measurements, colour, addresses, delivery date, rates, offers or any amount changes, the shopper reviews again, even if the total is the same.

Inside one short transaction, the server locks the attempt, cart, points, coupon and offer records, then checks cart version, product availability, prices, usage limits and balances. Each version of a cart can be bought once.

A checkout attempt can have many failed payments and at most one successful one. Each payment stores a unique reference, method, amount, result and time. An order with nothing to pay gets a ₹0 invoice. The invoice keeps the billing details, address, terms and line amounts for later downloads.

### Amounts saved per line

| Group | Saved on each purchased line |
| --- | --- |
| Product | Quantity, original unit price, stitching and colour charges |
| Benefits | Its share of discount, points and gift coupon, each kept separately |
| Settlement | Included tax, amount paid through the simulator and any exchange credit |
| Loyalty | Qualifying spend, and points earned on delivery |
| Adjustments | Linked entries for returned and refunded quantities and amounts, by how they were paid |

Money is whole paise. Percentage charges are rounded to the nearest rupee first. A shared amount is split in proportion to line value, and any leftover paise are assigned in a fixed order, so the shares always add up to the original. Tax is never added a second time.

For two ₹1,000 products with ₹100 paid in points, returning one gives ₹950 back as money and ₹50 as points. Damaged, defective or wrong items include customisation charges. Earlier refunds, exchange credits and pending refunds are subtracted first. A money refund can never exceed what was paid through the simulator.

### Loyalty

Tier spend is credited on delivery from amounts paid. Points are earned only on items without a discount, not on stitching or colour charges or on amounts paid by coupon. Redeemed points keep their original expiry, and only unexpired points are restored. Only points and spend already credited are reversed. A negative balance is carried forward and blocks redemption.

Each adjustment has a unique key, so a cancellation followed by its refund cannot restore the same points twice. Coupons, offer use and the yearly Diwali coupon are protected the same way.

## 18. Timer behaviour

Times are stored in UTC and business dates are worked out in IST. Each run of `advanceDueWork` handles everything overdue, oldest first, so a missed run is caught up by the next one. A step changes the record and saves its message together, after checking the record is still in the expected state. A step that fails stays due and is tried again.

Shipping, pickup, receipt, points expiry, reminders and Diwali coupons are each due separately. A shopper who reaches Platinum after Diwali is checked when their spend changes.

## 19. AI behaviour

The server checks each AI answer before using it. Recommended products must be published, visible to that shopper and in the catalog. Prices and actions come from the application, never from the model.

A daily allowance is counted per shopper and IST date. A retry of the same request counts once, and a failed request is given back.

Chats are saved in `chat_conversation` and `chat_message`, with or without a ticket, so a human who takes over sees a transcript the browser cannot alter. A ticket links to its conversation. A new stylist session does not recall earlier ones, and there is no saved-chat screen. Reports never include chat content.

The weave story is regenerated when the weave or state changes. The review summary is regenerated when a review is added, changed or removed.

## 20. Deactivated accounts

A shopper can deactivate only with no active order, return or refund. Sessions end at once and sign-in is blocked. Nothing is moved or erased. The record keeps an erase-after date, eight years later by default. Erasing data at that date is not built in this release.

An email that already has a shopper account, active or deactivated, cannot be registered again. The registration and deactivation messages are in PRD-02 J09. There is no email check or attempt tracking at sign-up. The email stays on the record, so it is unique in the shopper table. Sign-in and password reset messages still do not reveal whether an account exists.

Reviews show "Former customer" and their photos are hidden. Past sales and finance totals do not change.

**Reactivation** of a shopper account is out of scope for this build. A deactivated shopper cannot sign in or register again with the same email.

## 21. Reporting rules

Reports read confirmed orders, delivery events, cancellations, completed refunds and points and coupon entries. They use the product, weave, state, weaver, campaign and offer saved at purchase, and IST dates. A sale counts on its confirmation date, a cancellation on its cancellation date and a refund on its completion date.

Booked sales are totals after discounts, points and gift coupon payments, including extra charges and tax. Average order value divides them by the number of confirmed orders. Net collections are money received less completed refunds, shown beside booked sales. Coupon redemption is shown separately. Buyers are classed by their first confirmed purchase.

Visitor records carry no name or email, and today's funnel is shown as a separate live view.

# Session log: business analytics (PRD-08)

Date: 17 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build business analytics from wireframe and instructions"
2. "build sales and orders next"
3. "build products and crafts next"
4. "build artisan production next"
5. "build finance next"
6. "build marketing and loyalty next"
7. "build customer support next"
8. "build customers and funnel next"
9. "generate logs for this session like other sessions"

Part of the session was summarised automatically by the tool when it grew long.

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | The Business Analytics wireframe and build guide. |
| Order of work | One component at a time, in the order of the prompts above. All eight were built. |

### Claude's suggestions (not decisions)

Recorded in `decisions.md` for each component. The main ones:

| Topic | Suggestion |
| --- | --- |
| Exchanges | A replacement counts as an order worth ₹0, so a sale is not counted twice. |
| Detail pages | Each headline figure opens its own page instead of a pop-up, so the server checks the permission again. |
| Cancellations | Counted on the day they were made, at the money booked for the lines. |
| Category | Checkout now saves the product's category on each order line; older orders show "Not recorded". |
| Production | The report covers jobs assigned in the chosen dates. |
| Membership tiers | Shown as at the end of the chosen dates, on the owner's and the Marketing reports. |
| AI-only support | A ticket is human-assisted if a person was asked for or an executive acted before it was resolved. |
| Visits | A visit counts in the dates it began. The bag step is the bag page being opened. |
| Privacy notice | New `/privacy` page for the visitor cookie. **Its wording needs the owner's approval.** |

## What was built

The Business Owner's workspace at `/internal/analytics`. Figures are totals only, and every page checks the permission on the server.

1. **Overview:** six figures against the previous period, a page of daily figures for each, a trend chart, top products and payment methods.
2. **Sales and orders:** booked sales, cancellations, coupons, payment methods and fulfilment status.
3. **Products and crafts:** ranking, filters by category, weave, fabric, state and artisan, and stitching and custom colour units.
4. **Artisan production:** assigned, ready, overdue and unfinished jobs by weaver, with "Coming soon" placeholders.
5. **Payments and refunds:** receipts, refunds, net collections and payment enquiries. Read only.
6. **Marketing and loyalty:** campaign orders and discounts, members by tier and a points statement.
7. **Customer support:** tickets opened, resolved and reopened, time to resolve, ratings and handoffs.
8. **Customers and funnel:** registrations, first-time and returning buyers, and visits from product to order.

**Server and database:** the report pages only read. Two things changed in the store. Checkout saves the category with each order line. Opening a product, the bag or checkout records the step against a random number in a cookie, and the payment action records the order step, so a browser cannot claim one. A failure to record never blocks shopping.

No migration and no new dependency. Nine strings for the privacy notice were added to the development database.

**Sample data:** `npm run demo:analytics` adds fictional shoppers, orders, refunds, tickets and visits for 60 days, and `-- --remove` takes them away. It refuses to run against production.

## Checks

| Check | Result |
| --- | --- |
| Lint and type check | Passed |
| Unit tests | 405 of 405 passed |
| Analytics database tests | 13 of 13 passed |
| Analytics and checkout browser tests (desktop, production build) | 8 of 8 passed |
| Privacy page at 360 and 1440 px | No sideways scrolling |
| Full database and browser test suites | **Not run** |
| Keyboard-only check of the new screens | **Not done** |

## Failed attempts and corrections

- A very long shell command was rejected by Windows; smaller script files were used instead.
- A database test tried to record two successful payouts for one refund, which the database forbids. The test was fixed.
- Browser tests run at two screen sizes created the same staff email; a random part was added.
- An empty money chart showed an axis of ₹0.01, and tiny changes showed "↑ 0%". Both were fixed.
- A test used a value before declaring it, which broke the type check and build until the line was moved.
- The new customer test cleaned up its staff accounts the wrong way and left two fictional ones; they were removed and the test fixed.
- The sample shoppers were dated today while their orders started 60 days ago, so the report showed no registrations or first-time buyers. The sample script was fixed.

## Still open

- Nothing from this session is committed.
- The privacy notice wording needs approval.
- The live database needs the privacy strings. `seed:content` there may also add back other starting content that was deleted, so check first.
- The visit counter has no rate limit, so its numbers can be inflated. It cannot fake an order step.
- AI stylist and try-on are not built, so their figures are zero.
- The app has no AI ticket resolution, so sample "AI only" tickets must not be shown as real.
- An older overdue job shows only when the chosen dates include the day it was assigned.
- The catalogue lists 31 weavers, while `CLAUDE.md` says the test data has 10. One of them needs updating.
- There are no sample orders in the database now; load them before the demo.
- The live deployment has not been tested.

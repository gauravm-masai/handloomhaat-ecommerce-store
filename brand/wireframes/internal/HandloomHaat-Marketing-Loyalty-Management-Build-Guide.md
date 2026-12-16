# HandloomHaat | Marketing & Loyalty Management

Companion to HandloomHaat-Marketing-Loyalty-Management.html · PRD-05 J01–J08 · Desktop

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-05-Marketing-and-Loyalty-Management.md, this guide and the companion HTML. Inspect the existing internal workspace, database migrations and customer-facing services first. Implement Component 1 and proceed one component at a time following CLAUDE.md. Before editing, state acceptance criteria, affected files, migration impact and tests. Reuse the existing rules, persist manager changes in the database and verify their effects on the live storefront. Preserve all existing data. Demonstrate the result, review the diff and observe the project checkpoint. Do not stage, commit or push.

## Working agreement

Follow decisions.md, engineering/Architecture.md, engineering/Low-Level-Design.md, engineering/Coding-Practices.md and brand/HandloomHaat-Brand-Guide.md. Use PRD-01 for shopping, PRD-02 for staff permissions and the Mail Outbox, PRD-03 for catalog, PRD-04 for maker content, PRD-06 and PRD-07 for cancellations and refunds, and PRD-09 for AI boundaries.

The HTML is a standalone interaction example with a fixed 16 December 2026 IST clock, eight local hero assets, selected Batch 1 records and fictional metrics, shoppers and transactions. Reload restores fixtures. Never import these balances, store inline images, copy client-only permission checks or use a fixed clock in production. The checkout tester is illustrative. Use real quotes, schedules, stock-independent product visibility and immutable historical entries in the application. No external communications.

## 1. Internal workspace and permissions

Inspect src/app/internal, its layout, index and catch-all, src/modules/access/permissions.ts and current staff routing. Suggested workspace root is /internal/marketing. Register the six sidebar destinations in the shared shell and existing role-aware landing resolver. Respect other roles held by the same staff member. Keep permissions server-side on queries, actions, previews, media and exports. Do not route marketing staff through the Access Administrator guard.

| Workspace | Existing grant | Boundary |
| --- | --- | --- |
| Campaigns | marketing.campaign.manage | Immediate activation, audiences, linked placements and offers |
| Storefront content | marketing.content.manage | Drafts, media, order, targets and publication |
| Offers & coupons | marketing.campaign.manage and marketing.coupon.create as appropriate | Require coupon permission for code creation, including conversions from automatic offers |
| Members & points and Loyalty rules | marketing.loyalty.manage | Membership rules, eligibility, gift coupons and documented corrections |
| Reports | marketing.analytics.view | Read-only marketing and loyalty results |

Enforce each affected grant on combined writes. Catalog staff own product content, availability, collection composition and base prices. Marketing selects existing records and controls member visibility. Maker stories remain with PRD-04. Shopper membership never grants internal privileges.

Preserve the Soft Sage sidebar, Warm Ivory canvas, Madder Red actions, Peacock headings, Warm Taupe secondary text, Antique Gold hairlines and approved logo. Reuse existing global tokens and UI components, Source Serif 4 and Inter. Keep 6 px controls and 12 px panels. Check keyboard navigation, validation announcements, focus restoration, accessible date controls, readable statuses, empty/loading/retry states, long names and zoom at 1280 and 1440 px.

## 2. Storefront content | J01

Inspect Placement, HeroSlide, Look, LookPiece, src/modules/content, editorial and media. Trace current storefront reads before adding tables. Keep draft content separate from the published revision. If no revision storage exists, propose an additive migration preserving existing live content. Provide draft, preview, publish, replace, reorder and withdraw operations with conflict checks. Preview links must require permission and never expose a draft publicly.

- Homepage banners use approved artwork, accessible alt text and an existing target. Match product-linked hero photography to the selected product. Retain the homepage carousel selection behavior.
- Featured collections select existing collections. Articles support body and images. Lookbooks must support ordered product pieces and working links, beyond the prototype’s compact editor.
- Validate the destination type and ID for each placement. Preview the real destination. Never save arbitrary unvalidated URLs. Maintain stable ordering on position collisions.
- FAQs and information pages stay fixed. Link to maker records without copying their stories. Removing a placement preserves source content. Suppress unavailable or ineligible links without hiding unrelated placements.
- After commit, refresh affected storefront reads immediately. Check old and new target pages, homepage and editorial navigation in a second browser session. A saved draft must leave public content intact.

## 3. Campaigns go live on creation | J02 owner override

This decision supersedes PRD-05 J02 scheduling, pause and resume for campaigns. Keep separate offer validity dates and storefront content drafts unchanged.

- Show campaign name, audience, placement and offer counts, status and actions. Create & go live saves the name, audience, selected published placements and optional eligible offers in one transaction. Cancel writes nothing. Make it live immediately, with no campaign drafts, date fields, scheduling, approval, separate publish step or automatic expiry. Allow audience preview after creation.
- Provide Deactivate and Delete on live rows. Confirm each action. Deactivation leaves an inactive row with Delete available. Do not add edit, resume or reactivation controls. Deletion removes the campaign from management and assignment selectors. Keep a historical reference for confirmed orders, redemptions and reports.
- Immediately suppress campaign placements, pending marketing sends and linked offers for either action. Preserve source records. Never silently turn campaign-only links into independent promotions. Revalidate open carts before payment, refresh storefront caches and preserve confirmed totals. Independent offers retain their own dates and limits.
- Inspect Campaign.startsAt, endsAt and paused and every consumer including storefront, pricing, reports and seeds. Use server creation time and open-ended validity for new campaigns. Support nullable end if needed and a deletion marker for retained history. Map currently visible campaigns to live and paused, expired or future campaigns to inactive to avoid unintended launches. Review migration impact before applying. Do not change unrelated content or offers.
- Check permission and current state on each server action. Prevent duplicate creates and repeated state changes. Respect opt-in for simulated messages through the Mail Outbox only. Verify guest, shopper and tier visibility, immediate activation, cancellation, deactivation, deletion from live and inactive, historical reporting and unaffected unrelated placements.

## 4. Discounts and checkout | J03–J04, decision A

Reuse Offer, OfferProduct, OfferCollection, OfferRedemption and src/modules/offers and pricing. Inspect scripts/seed-offers.ts only as a reference. Never reseed the live store for this feature.

Support automatic or code-based offers, fixed or percentage value, eligible products or collections, minimum spend, cap, audience and tier, dates, total uses and per-customer uses. Support multiple eligible records in production. Distinguish unlimited from exhausted. Normalize codes. Reject conflicting active codes, invalid windows, non-positive values, percentages over 100 and invalid limits. Store exact paise and basis points. Deduplicate lines matched through multiple target paths.

Evaluate the eligible merchandise subtotal only. Clamp the discount to eligible value and cap. Apply one largest eligible discount per order. Reuse the existing pricing policy for ties. Present the winning benefit and reasons for rejecting others, including expiry, eligibility, minimum, exclusions or usage. Exclude discounted lines from points earning and redemption. Exclude stitching and colour fees from promotional and points calculations. Tax is included and delivery is free.

Use the same quote logic for storefront, preview, cart and checkout. Recalculate on quantity edits, code removal and immediately before confirmation. Show changed totals for review. A failed payment consumes no use or points. Make confirmed redemption transactional and idempotent across retries and concurrent final-use claims. Preserve confirmed amounts after later changes.

**Acceptance** — In Test checkout, WEAVE10 takes ₹500 off ₹5,000 and 200 points reduce the separate ₹3,000 full-price item to ₹2,800. Total ₹7,300. Also test two simultaneous benefits, a fixed discount above eligible value, exhausted limits, an expired open cart and zero available points.

## 5. Membership, visibility and gifts | J05

Reuse Membership, GiftCoupon, CouponEntry, src/modules/loyalty/config.ts, rules.ts, service.ts and membership.ts. Load settings from getLoyaltyConfig. Validate positive monetary values, ordered thresholds, dates and reminder settings. Display program terms from the same settings in the customer account. Require a change summary before material program changes. Preserve historical ledger entries and previously issued coupon terms.

- Join at Silver. Annual qualifying paid product spend on delivery reaches Gold at ₹25,000 and Platinum at ₹1,00,000. Include discounted merchandise at the paid amount. Show annual spend and remaining threshold. Repeat enrolment preserves the account, balance and history.
- Reset annual spend and tier to Silver on 1 January IST. Preserve unexpired points and history. Test ₹24,999, ₹25,000, ₹99,999, ₹1,00,000 and a qualifying refund across each boundary.
- Issue one ₹15,000 Diwali coupon per Platinum member per year on the configured date or upon later qualification. Deduplicate scheduler and qualification events. Notify the simulated outbox once. Expiry is the later of 31 December and 30 days from issue. Test 12 December issuance through 11 January.
- Show immutable issue, partial use, refund and expiry entries with a running coupon balance. Allow payment for undiscounted products and related colour or stitching charges. Exclude discounted items. No cash value or points earned on the coupon-paid portion. Credit refunds to the original coupon under PRD-07.
- Check member-only products and collections in listing, search, direct links, editorial placements, recommendations, cart and checkout. Use src/modules/catalog/visibility.ts and extend it consistently where needed. Restrict collection discovery independently from product composition. Any tier may access member-only items. A coupon cannot bypass restrictions. Preserve public craft passports and purchased passports.

## 6. Points and adjustments | J06–J07, decision B

Use PointsEntry and the existing transactional loyalty services. Default earning is one point per ₹100 of qualifying spend rounded to the nearest whole point. Each point is worth ₹1 and expires in 12 months. No artificial redemption ceiling. Limit redemption to eligible lines and available positive balance. Allocate redeemed points proportionally across those lines with deterministic rounding.

Record earned points on delivery only, using the paid amount for undiscounted products, excluding fees and coupon-funded amounts. Record order reference, timestamp, expiry lot and running balance. Remind once through the outbox before expiry. Remove only unused expired points. Include gift reward expiry reminders.

Search member ID or name and filter by tier. For adjustments require a selected member, whole positive quantity, credit or debit and nonblank reason. Record authenticated manager, exact time, signed delta and resulting balance atomically. Reject a manual overdraft, duplicate submission or stale concurrent debit. Do not overwrite history.

On cancellation or completed refund, restore only unexpired redeemed points for affected lines and reverse only already credited earnings and tier spend for those lines. Deduplicate by event and line. Carry any earned-point shortfall against future credits and block redemption until positive. Recalculate tier. Keep cancellation and refund controls with Support and Finance. Test partial refunds, expired points, replayed events and shopper isolation.

## 7. Reports | J08

Filter confirmed campaign orders by period and campaign. Count each order once across multiple lines. Show campaign discount totals and linked points from actual records. Label programme-wide measures separately. Show enrolments, members by tier, earned, redeemed, expired, adjusted, restored, reversed and outstanding points. Reconcile opening balance plus signed activity to closing balance. Use IST calendar boundaries and explicit empty states. Never fabricate views or clicks.

## Verification and handoff

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build using the configured test environment. Include controlled-clock tests for expiry, Diwali and January reset. Verify direct-action permission denial, preference filtering, immutable paid orders and concurrent redemption. Demonstrate draft versus live, campaign deactivation and deletion, mixed-cart pricing, a documented adjustment and updated reports. Report actual results, affected files, migrations, screenshots, limitations and a plain-language explanation of the server and database changes. Follow the repository checkpoint before proceeding.


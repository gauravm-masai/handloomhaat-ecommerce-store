# HandloomHaat | Membership, offers and reviews
Desktop implementation guide for Claude Code · 15 December 2026

Use HandloomHaat-Membership-Offers-Reviews.html as an interactive design reference. The three tabs are views within one offline preview. The audience picker, sample records, dated campaigns, mock bag, synthetic comments, catalogue photos in reviews and keyword-based summary are for demonstration only. No real points are spent and no review or image is uploaded. Refresh resets the session.

## Walkthrough

1. Start as Gold. Inspect the points statement and annual progress. Choose Guest, then sign in as the example non-member and join Silver. Reopening the membership screen should preserve enrolment. Switch to Platinum for the gift coupon.
2. As Gold open Offers. The sample bag contains Mayil at ₹14,900 and Neel at ₹2,499. Automatic savings of ₹300 give ₹17,099. Apply WEAVE10 to replace the automatic discount with ₹1,490. Redeem 424 points on the kurta for ₹15,485 payable. Try GOLD1800 and remove the qualifying piece. Switch to Platinum to test the coupon balance. EXPIRED and USED simulate rejection reasons.
3. Open Reviews and choose Shiuli Jamdani Saree. Submit a third verified-purchase example review to reveal the summary. Try a photo, filter by rating and enlarge an image. Switch to Guest or choose a product without a sample purchase to check the review gate.

## Integration plan

Read CLAUDE.md, engineering decisions, PRD-01 J03, J06, J17 and J22–24, PRDs 02, 03, 05, 06 and 07 and the homepage live-content contract. Reuse the existing storefront shell, product, eligibility, cart, quote, delivery, account, order and notification services. Do not replace the current flow with the HTML or introduce a second balance or price calculation. First build one vertical slice from an eligible delivered order to ledger, tier, member visibility and checkout redemption.

| Customer surface | Navigation and data |
|---|---|
| Membership | Public programme information linked from navigation. Authenticated enrolment, current tier, annual spend, progress, available balance, next expiry, statement and rewards in My Account. Link eligible collections to the shared PLP. |
| Offers | Campaign placements and the offers destination share eligibility with cart and checkout. Show dates, exclusions, minimum eligible spend, cap and reason an offer is unavailable. Link to eligible products. |
| Reviews | Use the PDP reviews section and an expanded view linked to the same product. Use the same aggregate in listings and quick view. Open writing from the specific delivered order line in My Account. |

## Membership and rewards

- Require a customer session to enrol. Create Silver once with an idempotent action. Never enrol customers at registration automatically. The sample audience switch is never a production permission mechanism.
- Qualifying annual spend reaches Gold at ₹25,000 and Platinum at ₹1,00,000. Use amount paid on delivery across products. Recalculate after refunds. Reset spend and tier on 1 January while retaining unexpired balances and statement history. Test one rupee below and at each threshold.
- Earn one point per ₹100 eligible paid on delivery. Round to whole points. Each point is worth ₹1 for 12 months. Discounted products, extras and amounts settled by gift coupon do not earn points. Keep order reference, date, amount, balance and expiry lots. Notify once before expiry in the simulated Mail Outbox. Expire unused amounts only.
- Confirm redemption once on successful order creation. Allocate points proportionally over eligible lines. Restore only unexpired points on cancellation or completed refund, once. Reverse applicable earnings and spend. Block redemption against a non-positive balance.
- On the configured Diwali date issue one ₹15,000 coupon per Platinum member per year. Issue it on later qualification if due. Notify the customer. Expire on the later of 31 December or 30 days after issue. Permit multiple orders up to the remaining balance. No cash conversion. Return refunded coupon value to the coupon. It can cover eligible extras on undiscounted items.
- Exclude ineligible products from public payloads, search, direct URLs, related products and coupon discovery before rendering. Test guest, signed-in non-member and every tier separately. Never ship all tiers' records in a public bundle as the offline demonstration does.

## Pricing and campaign lifecycle

- Marketing & Loyalty Manager configures audience, eligible products and collections, fixed or percentage discount, start and end, minimum, cap, usage limits, placement and campaign status. Validate configuration and active code uniqueness. Publish only approved changes. Pause linked offers with campaigns and require new dates after expiry.
- Use integer minor units. Compare eligible automatic and submitted code savings and apply the largest single discount. Exclude custom colour and stitching fees from discount and points bases. Limit fixed reductions to eligible merchandise. Reject invalid, expired, exhausted, below-minimum and audience-ineligible codes with useful reasons. Show the winning discount and the excluded alternative.
- Requote on quantity, offer, membership, date or eligibility changes. Points and gift coupons cannot pay discounted lines. Never allocate both against the same rupee. Delivery is free. Follow PRD-07 inclusive tax rules. Show revised totals before payment, preserve historical amounts and avoid double debits on retries.

## Reviews

- Read published reviews and photos publicly only for accessible products. Require an authenticated, owned, delivered order line to submit. Validate a whole rating from 1 through 5, review text and optional image attachments. Preserve draft on upload failure. Handle duplicate submissions. Never label seeded marketing content as verified customer opinion.
- Compute average, total count, histogram and filtered results from the same visible review set. Show the aggregate independent of display filters. Support photo-only, star filtering, newest and rating order, empty results, keyboard navigation and a labelled photo dialog.
- At three published reviews, generate 2–3 grounded sentences and 3–4 short tags labelled “AI-generated from customer reviews”. Refresh after a new or changed review, discard stale jobs and remove the summary below threshold. On failure keep original reviews accessible. Never replace customer comments with fabricated text.

## Ownership and release

Inventory all visible fields, owning editor, draft and publish permissions, data queries and refresh tests. Marketing & Loyalty owns programme settings, placements, offer terms and public copy through management screens. Catalog owns products, imagery and eligibility flags. Customers own their review submissions. Use authorised review workflows from the PRDs. Finance and support supply confirmed refund and reversal facts. Access Administrator grants permissions. Keep personal ledgers and submissions out of generic content editors.

Use published database content for headings, images, buttons, messages, labels and accessibility copy. Propagate revisions through the homepage event mechanism and customer-scoped updates. Refresh two open tabs without losing drafts. Verify scheduled expiry, cache isolation, signed-out transitions, coupon concurrency, retries, private records, keyboard navigation and live review aggregation. Run project type, lint, integration and browser tests before release.

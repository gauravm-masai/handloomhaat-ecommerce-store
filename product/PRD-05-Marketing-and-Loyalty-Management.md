# HandloomHaat | Marketing & Loyalty Management

**PRD-05 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

The Marketing & Loyalty Manager publishes storefront content, runs campaigns, manages promotions and rewards returning customers. This release includes member-only collections and offers. Early access, priority colour customisation, cultural events and referral rewards are deferred.

## 2. Roles and boundaries

| Role | Responsibility |
|---|---|
| Marketing & Loyalty Manager | Manage content, placements, campaigns, coupons, membership rules, points adjustments and performance reports. |
| Catalog Manager | Own products, collection contents, availability and base prices under PRD-03. Marketing selects existing records for promotion. |
| Artisan & Weaver Manager | Maintain the maker profiles linked from editorial content under PRD-04. |
| Customer | Browse public content and use eligible offers. Signed-in shoppers can enrol and use their own rewards under PRD-01. |

PRD-02 governs permissions. Membership is a shopper account state. It grants no staff permissions. Outbound communications are simulated: every message goes to the single Mail Outbox (PRD-02).

| Permission area | View | Create and edit | Publish |
|---|---|---|---|
| Banners, featured collections, articles and lookbooks | Marketing | Marketing | Marketing |
| Campaigns, offers and coupons | Marketing | Marketing | Marketing |
| Membership, points adjustments and gift coupons | Marketing | Marketing | Not applicable |
| Reports | Marketing | Not applicable | Not applicable |

## 3. Manager journeys and acceptance checks

### J01 · Publish storefront content

- [ ] Draft and preview homepage banners, featured collections, articles and lookbooks. Draft changes leave the public version intact.
- [ ] FAQs and information pages are fixed in this release. Weaver stories come from their profiles (PRD-04).
- [ ] Choose the order and destination of featured items. Publish and verify each placement opens the selected product, collection, maker or page.
- [ ] Replace or withdraw a placement without deleting its source record. If a linked product is unpublished, stop featuring it and preserve unrelated content.

### J02 · Run a campaign

- [ ] Set a campaign name, audience, start and end times, placements and optional offer. Reject an end time before or equal to the start.
- [ ] Preview as a guest, registered shopper and eligible member. Verify each sees only permitted content. Simulated marketing messages respect communication preferences.
- [ ] Check visibility before launch, at launch and at expiry. Pausing hides campaign placements and suspends its linked campaign offer. Resuming after expiry requires new dates.

### J03 · Create discounts and coupons

- [ ] Create automatic and code-based offers with a fixed amount or percentage. Choose the eligible products or collections, audience, dates, minimum eligible spend and optional discount cap.
- [ ] Reject duplicate active codes, non-positive discounts and percentages above 100%. A fixed discount cannot exceed eligible merchandise value.
- [ ] Set total and per-customer usage limits. A failed payment consumes no use. A confirmed order counts once even when confirmation is repeated.
- [ ] In a mixed cart, count only eligible items towards the minimum and discount. Explain rejection for an expired code, unmet minimum, excluded item, ineligible customer or exhausted limit.

### J04 · Check pricing through checkout

- [ ] Verify the displayed offer matches the cart calculation. Removing a code or changing quantities recalculates eligibility before payment without changing the catalog base price.
- [ ] Test an automatic discount, coupon and points together under decision A. Show the applied benefit and explain any excluded discount. Never deduct more points than available.
- [ ] Recheck eligibility when an offer expires in an open cart. Show the revised total before confirmation. Preserve confirmed order amounts when an offer changes later.

### J05 · Manage membership tiers and benefits

- [ ] Shoppers join as Silver, become Gold at ₹25,000 of qualifying spend in a calendar year and Platinum at ₹1,00,000. Show the current tier, this year's spend and the next threshold. Repeat enrolment preserves the same balance and history.
- [ ] On 1 January, spend starts again from zero and every member returns to Silver. Unexpired points and history stay.
- [ ] Verify progress immediately below and at a threshold. Crossing it activates the corresponding benefits. Recalculate after a qualifying refund under decision B.
- [ ] At Diwali, on a date the manager sets, each Platinum member receives a ₹15,000 coupon, with a message to the Mail Outbox. A member who reaches Platinum later receives it as soon as they qualify. One per member per year.
- [ ] The coupon is valid at HandloomHaat until 31 December, or for 30 days from issue if that is later. It cannot be applied to a discounted item. It can be used across orders until spent, earns no points on the amount it pays, and has no cash value. A refund of an amount it paid goes back to the coupon (PRD-07). On an item without a discount, it can also pay stitching and custom colour charges.
- [ ] Mark a product member-only. Guests and non-members cannot see or buy it, including through search, a direct link or a coupon. Members of any tier can see it. Offers can be limited to a tier.
- [ ] Verify membership restrictions never block an otherwise public craft passport or a customer's purchased passport.

### J06 · Configure earning, redemption and expiry

- [ ] Members earn 1 point for every ₹100 spent. Each point is worth ₹1 and expires after 12 months. Display these terms and the available balance in the member account.
- [ ] Round points to the nearest whole point (₹1). There is no limit on how many can be redeemed. Expired points leave the balance and cannot be used, including when a refund would return them.
- [ ] Test an eligible purchase, a discounted item, an excluded item and a non-member purchase. Only qualifying spend earns points. Record the order reference, amount, date and running balance.
- [ ] Apply points, remove them and retry a failed payment. Only a confirmed order spends points. Repeated confirmation cannot deduct them twice.
- [ ] Simulate approaching expiry. Send one reminder to the Mail Outbox identifying the points or reward and expiry date. At expiry, remove only the unused expiring balance and record the change.

### J07 · Correct balances and reverse transactions

- [ ] Credit or debit a selected member with a mandatory reason. Record the manager, time, amount and resulting balance. Reject an unexplained adjustment or manual debit exceeding the available balance.
- [ ] Process a cancellation and a partial refund using PRD-06 and PRD-07 outcomes. Apply decision B only to affected items. Replaying the same event leaves balances unchanged.
- [ ] Reconcile the member statement with earned, redeemed, restored, reversed, adjusted and expired points. A shopper cannot view another member's history.

### J08 · Review campaign and loyalty results

- [ ] Filter by period and campaign. Show confirmed orders using the campaign offer, discount totals and points from real store data. Count a multi-item order once. Show views, clicks and click-through for each campaign, counted anonymously on campaign banners and featured collections on the homepage (built 18 Dec 2026; articles and lookbooks are not counted).
- [ ] Show enrolments, members by tier, points earned, redeemed, expired and outstanding. Verify closing balances include adjustments and reversals.

## 4. Agreed rules

**A · Combining benefits.** Apply the single largest eligible discount per order. A discounted product takes no points: they cannot be used on it and it earns none. Points apply only to products without a discount. Custom colour and stitching fees are excluded. Shown prices include tax, and discounts apply to them. Delivery is free. For example, with 10% off a ₹5,000 saree and ₹200 of points against a ₹3,000 saree with no discount, the total is ₹4,500 plus ₹2,800, which is ₹7,300.

**B · Earning and reversals.** Credit points on delivery, using what was paid for products without a discount. Tier spend is credited on delivery for all products, using the amount paid. Allocate redeemed points proportionally across the lines that used them. On cancellation or completed refund, restore that line's unexpired redeemed points and reverse only earnings and tier spend already credited. If earned points have already been spent, carry the shortfall against future earnings and block redemption until the balance is positive.

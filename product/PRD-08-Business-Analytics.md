# HandloomHaat | Business Analytics

**PRD-08 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

The Business Owner can review store performance, identify changes and investigate their causes through read-only reports. The dashboard covers sales, customers, products, artisans, marketing, loyalty, support and simulated financial activity. Accounting, tax reporting and artisan settlements are outside this release.

## 2. Roles and boundaries

| Role | Access |
|---|---|
| Business Owner | View all business reports and filter aggregate results. This role grants no operational actions or permission management. |
| Marketing & Loyalty Manager | View campaign and programme results under PRD-05. No access to other business reports through this role. |
| Other roles | No business-wide reporting access unless separately granted under PRD-02. |

Reports use aggregate results. Exclude customer identities, measurements, photographs, conversations and private case details. Orders of deactivated accounts stay in historical sales totals. Label simulated payment, delivery and refund results.

## 3. Reporting journeys and acceptance checks

### J01 · Review store performance

- [ ] Select a date range and compare confirmed orders, booked sales, average order value, completed refunds and open support tickets with the preceding period of equal length. Show the dates being compared.
- [ ] Open a summary metric and verify its breakdown preserves the period and reconciles to the displayed total. Clear filters to restore the overall view.
- [ ] Display the last refresh time. Distinguish zero activity from unavailable data. If the prior value is zero, show the absolute change without a percentage.
- [ ] Verify an owner can read reports but cannot edit source records. A user with only the Access Administrator role cannot open a report by direct link.
- [ ] The setup script adds sample orders covering the last 60 days, so the current and preceding periods both have data.

### J02 · Explain sales and order trends

- [ ] Count each confirmed order once. Exclude failed attempts and duplicate confirmations. Break down orders by day, payment method and fulfilment status.
- [ ] Calculate booked sales from confirmed checkout totals after discounts, points and gift coupons, including extras and tax already in the price. Divide by confirmed order count for average order value.
- [ ] For orders of ₹2,000 and ₹4,000, verify two orders, ₹6,000 booked and ₹3,000 average. A later ₹500 refund appears in the refund period without changing the original booking.
- [ ] Show cancellations separately by affected value and distinct order count. A partial cancellation must not mark the entire order cancelled. Deactivating a shopper account leaves historical sales totals unchanged.
- [ ] Orders paid with a Diwali coupon are regular orders. Show the coupon value redeemed separately.

### J03 · Understand customer behaviour

- [ ] Show registrations, distinct purchasing customers and first-time versus returning buyers. Classify each buyer once using their first confirmed order before or during the selected period.
- [ ] Compare sessions reaching product view, cart, checkout and confirmation in sequence. Count repeated steps once per session. For 100 product-view sessions and 8 reaching confirmation, show 8% conversion.
- [ ] A session ends after 30 minutes without activity, the Google Analytics default.
- [ ] Show sessions using the AI stylist or virtual try-on and how many subsequently placed an order in that session. Count each feature separately and retain no photos, generated images or chat content in reports.
- [ ] Record funnel steps in the store's own database against a random visitor ID held in a cookie, with no name or email. A new visit appears on the next dashboard refresh, including today's visits in a clearly marked live view.
- [ ] The setup script adds sample visits for the last 60 days. The privacy notice mentions the cookie.
- **Later**: Google Analytics (GA4) for traffic sources and devices, viewed in its own screens.

### J04 · Identify product and craft demand

- [ ] Rank products by units ordered and merchandise value. Filter by category, weave, fabric, state of origin and artisan. Use order-time attribution so catalog edits do not rewrite historical results.
- [ ] Calculate merchandise value after allocated discounts and points, excluding extra services and delivery. Show custom colour and stitching charges separately so totals reconcile to booked sales.
- [ ] Show units with custom colour, stitching or both. A saree with both services contributes once to total personalised units and once to each relevant service count.

### J05 · Review artisan production and delivery

- [ ] Show jobs assigned, ready and overdue for each weaver. Include work recorded by managers for weavers without logins. Credit the assigned maker, not the person entering the update.
- [x] Show production stages: where each made-to-order job had got to at the close (being made, overdue, ready to pack, packed, shipped, delivered). Built 18 Dec 2026; this replaces the earlier "Coming soon" placeholder.
- [x] Show delivery performance: delivered on time, delivered late with average days late, and late and still open, against the date promised to the customer, per assigned artisan. Built 18 Dec 2026; this replaces the earlier "Coming soon" placeholder.

### J06 · Evaluate campaigns and loyalty

- [ ] Filter by campaign and compare distinct confirmed orders using the offer and discounts granted. A multi-item order using one offer counts once.
- [ ] Show enrolments, members by tier, points earned, redeemed, expired and outstanding. Reconcile closing balances with opening balances, adjustments, restorations and reversals.
- [ ] Verify identical filters produce the same totals for the owner and Marketing & Loyalty Manager under PRD-05. Only the latter role grants campaign editing.

### J07 · Review AI and human support

- [ ] Show tickets opened, resolved, reopened and outstanding at period end. Reopening moves the original ticket back into the queue without creating a second ticket.
- [ ] Classify resolved tickets as AI-only or human-assisted. Count a handoff once per ticket even if reassigned. Exclude general chats without tickets.
- [ ] Compare median resolution time and average customer rating for both groups. Measure from first submission to final resolution and show the rating count. Unrated cases are excluded from the average.

### J08 · Monitor simulated payments and refunds

- [ ] Show successful and failed payment attempts by method. Count collections once per verified receipt.
- [ ] Show requested, pending, processing, declined and completed refunds separately. Only confirmed completions reduce collections. A repeated completion event changes no total.
- [ ] Calculate net collections as verified receipts less completed refunds in the selected period.
- [ ] Show disputed payments and refunds awaiting human review as counts and amounts. The owner cannot approve a refund, change a payment or open private case notes.

## 4. Agreed rules

- **Reporting period.** The last 30 complete calendar days in Indian Standard Time, compared with the preceding 30. Use the selected period's closing date for historical open balances.
- **Headline sales measure.** Booked sales and net collections side by side. Bookings show what customers ordered at confirmation; collections show money received less refunds.

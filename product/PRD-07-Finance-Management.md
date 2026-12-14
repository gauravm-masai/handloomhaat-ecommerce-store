# HandloomHaat | Finance Management

**PRD-07 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

The AI Finance Agent verifies simulated payments, issues invoices and prepares refund amounts. Only the Human Finance Manager processes refunds. Complaints go to Human Customer Support, which consults the Finance Manager on payment matters. Payment is prepaid by UPI, card or net banking; there is no cash on delivery. All payment, refund and notification outcomes are simulated, with success or failure only. No real payment credentials or transfers are required.

Accounting, bank reconciliation, tax administration, artisan payouts and detailed financial reporting are outside this release.

## 2. Roles and boundaries

| Role | Responsibility |
|---|---|
| AI Finance Agent | Check payment evidence, issue invoices, calculate refund amounts and escalate exceptions with a reason. Cannot process refunds. |
| Human Finance Manager | Investigate discrepancies, advise Customer Support on disputes and approve, decline and process all refunds. |
| AI and human customer support | Initiate refund requests and relay outcomes under PRD-06. Neither can approve a refund. |
| Signed-in customer | View payment and refund progress and download invoices for their own orders under PRD-01. |

PRD-02 governs access, account deactivation and record retention. PRD-03 supplies tax-inclusive prices. PRD-05 governs discounts and loyalty adjustments. PRD-06 governs cancellation and return eligibility.

## 3. Finance journeys and acceptance checks

### J01 · Verify prepaid orders

- [ ] For simulated UPI, card and net banking, match the payment reference, checkout and amount to the final payable total. Confirm a matching success as paid and release the order to fulfilment once.
- [ ] A failed attempt leaves checkout details available for retry. It consumes no coupons or points.
- [ ] Replay a successful result. Verify one order, one invoice and one set of loyalty changes.
- [ ] An order with nothing to pay, after discounts, points or a gift coupon, skips payment and is treated as a regular order with a ₹0 invoice.

### J02 · Issue and retrieve invoices

- [ ] Generate one uniquely numbered invoice per confirmed order using the original billing details, line quantities, prices, customisation charges, discounts, points redeemed and payment terms. Delivery is shown as free.
- [ ] Prices include 18% GST, a setting. Show the included tax without adding it again. An item priced ₹1,180 shows ₹180 tax and totals ₹1,180.
- [ ] Keep the priced invoice available to the buyer even when gift packaging hides prices. Repeated downloads and later catalog edits preserve the original invoice number and amounts.

### J03 · Investigate payment complaints

- [ ] A customer-reported payment complaint goes to Human Customer Support first, as high priority. Support asks the Finance Manager for payment information. Leave unrelated orders unaffected.
- [ ] Give the Human Finance Manager the order, payment attempts, the amount paid, support context and the executive's question.
- [ ] The manager records whether the payment is confirmed, with a reason. Support replies to the customer. A complaint never creates a second order.

### J04 · Calculate a full or partial refund

- [ ] Match the support request to its order, eligible quantities, reason, payment and confirmed cancellation or accepted return. After a return is requested, simulated pickup and receipt happen automatically, one minute each. A pickup request alone cannot trigger a refund.
- [ ] Use the original amount collected for the affected lines after allocated discounts and points. Include customisation charges for damaged, defective or wrong items. Never convert redeemed points into a cash refund.
- [ ] For two equal items of ₹1,000 each with ₹100 paid in points and no discount, refund ₹950 for one item. PRD-05 handles the corresponding points separately.
- [ ] Subtract prior refunds and reserve amounts already being processed. Reject excess quantities or amounts even on approval. Resubmitting the same request returns its existing reference.

### J05 · Process a refund

- [ ] For a confirmed cancellation or received return, the AI Finance Agent prepares the amount. It waits as pending until the Human Finance Manager processes it. No AI agent can.
- [ ] Show the proposed calculation, supporting records and remaining refundable balance. The manager can request clarification, approve an eligible amount or decline with a reason.
- [ ] Record the reviewer, decision, time and reason. An approval processes once against the original payment. A decline updates support without moving funds.
- [ ] Show the request as pending until simulated success confirms the amount and refund reference. A failure returns it to the manager. Repeated success records the refund once.

### J06 · Keep customer and support records consistent

- [ ] Show the same refund reference, affected items, amount and status in finance, support and the customer’s order history. Distinguish requested, pending review, processing, completed and declined outcomes.
- [ ] Simulate customer updates for review, completion and decline. Keep internal notes private. A failed payment or refund must never generate a success message.
- [ ] Reconcile a partial refund against the original invoice and remaining paid balance. Trigger PRD-05 adjustments only for affected lines and verify a cancellation followed by its refund does not restore points twice.

## 4. Agreed rules

- **Damaged or wrong items.** Refund the full amount paid for that item, including customisation.
- **Payment.** Prepaid only. No cash on delivery.
- **Refund destination.** A refund goes back to how it was paid: money to the payment method used, gift coupon value to the coupon.
- **Delivery.** Free, so there is no delivery charge to refund.
- **Tax.** 18% GST, included in shown prices. It is worked out on the amount after discounts. Points and gift coupons are ways of paying and do not reduce it. The GST amount is rounded to the nearest rupee.

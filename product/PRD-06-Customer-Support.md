# HandloomHaat | Customer Support

**PRD-06 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

The AI Customer Support Agent handles routine enquiries and eligible requests end to end. A Human Customer Support Executive takes over critical cases, exceptions and customer-requested escalations. Both work from the same conversation and ticket history.

This release includes a working conversational agent on Google Gemini, a human support queue and simulated delivery, payment and notification outcomes. Routine fulfilment continues automatically.

## 2. Roles and boundaries

| Role | Permitted actions |
|---|---|
| Guest | Read FAQs. Sign-in is required for chat, personal assistance, tickets and human escalation. |
| Signed-in customer | Chat, discuss own orders, submit photos and documents, request actions, reach a human, track and reopen own tickets and rate support. |
| AI Customer Support Agent | Answer from published policies and current records, manage tickets, start packing and shipping for ready customised orders, process eligible cancellations, returns and exchanges, and raise refund requests. It cannot process a refund. |
| Human Customer Support Executive | Resolve escalations, view all current orders and initiate refund requests. Customer details are read-only. |

Neither support role processes or approves refunds; only a Human Finance Manager does. PRD-07 governs financial decisions. PRD-02 governs access and account deletion. PRD-01 covers customer entry points and order history.

## 3. Support journeys and acceptance checks

### J01 · Get help without opening a ticket

- [ ] A guest can read FAQs and policies. Opening chat asks them to sign in.
- [ ] A signed-in customer asks about a product, care, delivery or return policy. The agent answers from published information without creating a ticket. Chat counts towards the 20 AI messages a day; after that, FAQs and direct ticket submission stay available.
- [ ] Supply an order ID while signed out. Require sign-in before confirming any order details, accepting an attachment, raising a ticket or requesting a human.
- [ ] After sign-in, resume the question and verify ownership. Refuse access to another customer’s order or ticket even when its exact ID is supplied.

### J02 · Resolve routine questions through conversation

- [ ] Open chat from an order and ask where it is. Report whether it is being made or ready, its shipping status and available delivery estimate for the selected item.
- [ ] Ask a follow-up about payment or refund progress. Use the same order and the latest finance record. If several items match, ask which one before acting.
- [ ] When records are missing or contradictory, explain what cannot be verified. Offer an authenticated handoff instead of inventing an outcome. If the agent is unavailable, keep FAQs and direct ticket submission accessible.

### J03 · Submit and track a case

- [ ] For an issue requiring follow-up, capture the description, relevant order line and supporting documents or photos. Allow retry after an upload failure without losing the description.
- [ ] Submit once and show a unique ticket ID. Retrying the same submission returns the existing ticket. General enquiries need no order number.
- [ ] Show the ticket in the customer’s history with status, replies and next action. Simulate notifications on creation, requests for information and resolution. Keep internal notes private.

### J04 · Cancel an order or item

- [ ] Check eligibility by line using the purchase terms and latest shipping records. Explain exclusions before asking the customer to confirm the exact items and expected refund.
- [ ] Recheck eligibility on confirmation. If packing has started, stop and explain. Otherwise the AI cancels the selected lines once and leaves other lines active.
- [ ] Refuse to cancel a customised line, however the request is worded.
- [ ] Raise a refund request for money collected.

### J05 · Arrange a return or exchange

- [ ] Check delivery date, item type, reason and applicable window. Test the final eligible day and the first excluded day using the same terms shown at purchase.
- [ ] For damage, defects or incorrect goods, accept photographs and route disputed or unclear evidence to a human. Personalisation alone must not automatically dismiss such a claim.
- [ ] Confirm the requested remedy before starting simulated pickup. Pickup and receipt then happen automatically, one minute each. An exchange is only for the same product again. For anything else, return the item and place a new order.
- [ ] Show pickup, receipt and replacement or refund progress against the original line. A second request for the same active return opens its existing record.
- [ ] An exchange creates a new order linked to the original, with the same product and customisation choices. The amount paid before is credited against it; any difference is paid or refunded. Damaged, defective or wrong items cost the customer nothing extra. It is fulfilled like any new order.

### J06 · Hand over to a human

- [ ] Escalate immediately on a signed-in customer’s request, a payment, safety or legal complaint or a restricted decision. Every complaint and every ticket the AI cannot handle goes to Human Support first. Escalate unresolved uncertainty when clarification does not settle it.
- [ ] Place the case in the human queue with the transcript, issue summary, affected records, evidence, actions already taken and escalation reason. If no executive is available, show the ticket ID and queued status.
- [ ] For a payment dispute, the executive asks the Human Finance Manager for the payment facts and stays the owner of the ticket.
- [ ] Payment, safety and legal cases are high priority; all others are normal. An executive can filter by priority and status, take ownership, reply and request evidence. Once assigned, the AI stops taking independent actions on that case.
- [ ] Record who took each action and when. A human-only decision remains pending until the authorised person records an outcome.

### J07 · Follow shipping

- [ ] A Human Customer Support Executive can list all current orders. When a customised order is ready, the AI Customer Support Agent starts packing and shipping, and it moves from Placed to Packed to Shipped to Delivered automatically (PRD-04). Verify each change appears in customer tracking. No staff role starts or advances it by hand.
- [ ] If the AI agent is unavailable, pending shipping starts automatically at the end of the day (PRD-04).
- [ ] Reject attempts to ship cancelled items. Each milestone produces one customer notification.
- **Out of scope for this build**: production delays and failed deliveries.

### J08 · Follow a refund through finance

- [ ] Send PRD-07 the order, affected lines, reason and original payment reference. A retry reuses the existing refund request. A Human Finance Manager processes every refund.
- [ ] Distinguish requested, pending review, processing, completed and declined outcomes. Display the finance-confirmed amount and status. A submission acknowledgement alone cannot mark a refund complete.
- [ ] On confirmed cancellation or completed refund, apply PRD-05 adjustments only to affected lines. Verify a cancellation followed by its refund does not restore the same points twice.

### J09 · Close, reopen and rate support

- [ ] Record a resolution summary and notify the customer. Keep the case open while a promised action is pending.
- [ ] Reopen an unresolved issue under the same ticket ID with its correspondence and attachments intact. Return escalated cases to the human queue.
- [ ] Allow the customer to rate a completed interaction. Verify the rating belongs to that interaction and cannot be submitted by another customer.

## 4. Agreed rules

- **Cancellation.** Uncustomised items can be cancelled until packing starts, at least 10 minutes after the order. Customised items cannot be cancelled.
- **Returns.** Standard items: seven calendar days after delivery. Customised items: damage, defect or wrong item only, within the same window. Disputed or late claims go to a human.
- **Exchanges.** Same product only.

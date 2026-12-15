# HandloomHaat | Shopping bag
Claude Code implementation guide · 15 December 2026

Use HandloomHaat-Cart.html as an offline interaction reference. It combines the listing, product details, bag and a checkout review. The two starter items, sample measurement profiles, browser persistence and seven-day delivery estimate with five extra days for stitching are demonstration choices. Never seed an actual customer's bag. Do not copy the embedded catalogue, sample policies or local storage into production.

## First slice

Read CLAUDE.md, the engineering decisions, current schema and PRDs 01–07. Use the shared storefront layout and the established brand tokens. Inventory every field, owner, edit and publish grant, query, invalidation event and test. Deliver one authenticated add through reload, edit and remove with two live tabs. Respect PRD-01 J14–17 and the guest access rules.

| Surface | Source and ownership |
|---|---|
| Heading, empty state, actions, accessible labels, errors, recommendation placement and order | Published UiString and Placement records edited by Marketing & Loyalty Manager |
| Product, image, alt text, SKU price, colour, size, stock, availability and customisation eligibility | Product, Variant, ProductImage and approved configuration from Catalog Manager |
| Weaver attribution | Approved Weaver association from Artisan & Weaver Manager |
| Bag, saved products and chosen profile | Authenticated customer records, CartLine, WishlistItem and MeasurementProfile. Only the customer controls their selections |
| Charges, offer allocations, dates, tax and totals | Shared server quote and fulfilment services. Map policy editors and grants to PRDs 03, 05 and 07. Marketing owns offer rules. Keep calculations out of display components |
| Help and escalation | Approved Support content and support workflow |
| Permissions | Access Administrator grants separate editing and publishing permissions. Audit revisions |

## Page and interactions

- Use the existing bag route or /cart. Provide a header count of units, return to filtered shopping, one h1, line list, summary, support, stylist entry, saved items and complementary suggestions. Use ivory canvas, peacock actions, tobacco text, madder metadata and a parchment summary. Keep 4:5 imagery, two desktop columns and a single mobile column. Announce changes, preserve focus after mutations and provide accessible stepper names.
- Guests selecting Add sign in and return to the same product with safe draft choices. No guest bag or merge. Resolve customer identity on the server. Persist to the database across devices. Never store try-on photos or results. Keep customer responses outside shared caches.
- Use stable line IDs. Merge only exact matches on variant, normalised colour, stitching options and measurement profile/version. Different configurations stay independent. Validate profile ownership, eligibility and quantity limits for every mutation. Use transactions, optimistic version checks and idempotency keys. Reconcile failed optimistic edits with the authoritative bag.
- Show matching product image, maker, variant, unit rate, configuration, quantity, line total and delivery date. Edit in a labelled dialog. Preview revised price and promise before saving. Cancel leaves the line untouched. Remove with undo subject to revalidation. Move between saved and active items atomically, preserving options. If WishlistItem lacks configuration support, extend the model before enabling moves.
- Calculate in integer minor units. For eligible blouse stitching apply the higher of ₹799 or 10% of base price per unit. Eligible custom colours add 25% and 15 days. Apply approved rounding, stacking and discount allocations from the shared pricing service. Show each actual saving, delivery at zero, applicable tax treatment and estimated payable total. Requote after each mutation. Never assume an offer, tax or delivery lead time.
- Validate the quote and availability again before checkout. Surface old and new amounts and require review of changes. Mark unavailable lines and block purchase until resolved. Preserve unaffected items. Carry the quote version and configured lines to checkout for address, gifting, offers, points and final review. No order creation from the bag.
- Subscribe to published catalogue, price, policy, placement, maker and UI revisions and private customer bag events using the homepage delivery mechanism. Invalidate affected caches after commit. Reconcile on reconnect, focus and session expiry. Never overwrite unsaved dialog edits silently. Suggestions never mutate the bag. Hide unavailable suggestions.
- Support loading, offline retry, failed edits, empty and saved-only states, expired sessions and inaccessible products. Keep checkout disabled during stale or incomplete quotes.

## Acceptance checks

1. Reference basket of ₹18,500 plus ₹1,850 stitching and ₹2,499 kurta totals ₹22,849. Increase the saree to two for ₹43,199. Remove stitching for ₹39,499. Confirm dates change and the kurta remains untouched.
2. Add the same saree with two profiles. Edit one, move it to saved items, restore it and verify the other line. Test invalid size, revoked profile, failed transfer, repeated click, last removal, undo and reloading an empty bag.
3. Withdraw a SKU and change another price through authorised screens while two tabs are open. Confirm prompt refresh, price warning and checkout block. Verify account isolation, sign-out and return on another device.
4. Check keyboard, mobile, screen reader feedback, Back navigation and filtered return. Run project lint, types, unit, integration and browser suites.

The offline preview stops at a review dialog. Real sign-in, database persistence, manager publication, live repricing, stock changes, offers, points, AI chat and checkout require connected application implementation.

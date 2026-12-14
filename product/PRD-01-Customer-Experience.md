# HandloomHaat | Customer Experience

**PRD-01 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

Customers can discover handloom products, verify their origin, personalise a purchase and manage it through delivery and aftercare. This release includes 28 journeys covering 133 stories: 130 original ones and 3 added ones [147–149]. Items marked **Later** are not in this release. Weaver pages are covered in a separate PRD. Payments, delivery and outbound communications are simulated. Customers can inspect their outcomes without real charges or messages.

## 2. Access and shared rules

| Customer state | Permitted actions |
|---|---|
| Guest | Browse and search by words, and read help and FAQs. No cart, wishlist or interactive AI (support chat, stylist, image search, try-on). Guests can read the AI weave story and review summary. |
| Signed-in customer | Also use a cart and wishlist, use AI support chat, the stylist and image search (20 messages a day in total), try on products (adults only, 5 a day), manage personal records, check out, access own orders, review purchases, enrol in loyalty and raise support tickets. |
| Loyalty member | Also earn and redeem points and access eligible member benefits. |

Apply these rules at every entry point, including AI conversations. A guest who selects Add to cart is asked to sign in, then returns to the same product. Support and finance agents follow PRD-06 and PRD-07. Fulfilment starts automatically after order confirmation. Production updates come from PRD-04. Catalog and offer rules come from PRD-03 and PRD-05.

If an AI feature fails or is unavailable, show "AI is not available right now". The rest of the page keeps working, and a failed attempt does not count against a daily limit.

**Deferred original stories** — US-08 saved style preferences, US-32 product comparison, US-35 saved searches and alerts, US-37 product videos, US-49 restock alerts, US-71 saved styling chats, US-72 multilingual stylist, US-78 side-by-side try-on, US-95 wishlist sharing, US-132 early access, US-133 priority colours, US-134 cultural events and US-135 referrals.

## 3. Customer journeys and acceptance checks

Each heading states the customer goal. Each checkbox defines expected behaviour and doubles as a test. Numbers in brackets refer to original US identifiers. For example, J01 [02] covers US-02. Check a grouped item only after verifying every listed case.

### J01 · Browse, sign in and recover access

- [ ] [01] As a guest, open a product and select Add to cart. Sign in, return to the same product and add it.
- [ ] [02] Register and sign in by email and password, giving a date of birth.
- **Later** [03]: mobile and Google sign-in.
- [ ] [04,05] Invalid credentials fail. Request a password reset; the link arrives in the simulated Mail Outbox (PRD-02). Complete the reset and verify only the new password works. The link expires and works once.
- **Later**: OTP sign-in.
- [ ] [12] Sign out and verify private pages require login. Confirm account deletion and verify the deactivated account cannot sign in. Deletion is refused while an order is active (PRD-02 J09).

### J02 · Manage my details and permissions

- [ ] [06,07] Edit a profile and maintain two delivery addresses. Reopen the account and verify both addresses and the updated profile.
- [ ] [09] Save measurements for two people. Editing one leaves the other unchanged and both remain selectable for stitching.
- [ ] [10,11] Change communication preferences and AI consent independently. Verify saved choices govern subsequent optional messages and photo processing.

### J03 · Explore the storefront

- [ ] [13,14,19] Open a featured collection, category, subcategory, new arrivals, bestsellers and exclusives. Each destination shows the corresponding products. Bestsellers are the products with most units sold.
- [ ] [15,16,17] Browse by region, craft, weave, fabric and occasion. Verify each result against the selected catalog attribute.
- [ ] [18,22] Open a featured artisan, editorial article, lookbook and cultural story from the storefront.
- [ ] [20,23] Reach current offers, membership benefits, information pages, policies, FAQs and support through navigation.

### J04 · Find products by words or image

- [ ] [24,25] Type part of a known product name. Select a relevant suggestion and verify keyword search also finds it.
- [ ] [26] Search for a lightweight summer wedding saree under ₹10,000. Check category, price and occasion against known matching products.
- [ ] [27] As a signed-in customer, upload a reference image and verify visually similar catalog items appear. An unreadable file permits retry.
- [ ] [34] Search for an impossible combination. Show no exact matches and label suggested alternatives separately.

### J05 · Narrow and revisit results

- [ ] [28] Apply and clear price, colour, fabric, weave, state, region, occasion and size filters individually. Combined filters must all hold. Choosing weave Kanjeevaram and fabric Silk shows only Kanjeevaram silk sarees.
- [ ] [29] Verify relevance, price, popularity and newest ordering against a catalog with known rankings. Popularity means most units sold.
- [ ] [30,31] Compare listing images, price and ratings with product details. Every listing shows weave, state of origin, fabric and weaver name. Closing quick view preserves the filtered list.
- [ ] [33] Open two products and find both under recently viewed during the visit.

### J06 · Check a product before buying

- [ ] [36,38] Browse images, zoom and open full screen. Every product shows weave, state of origin, fabric and weaver name. Verify description, dimensions, specifications and materials for the selected product.
- [ ] [147] Show an AI-written story of about 50 words about the weave, based on its name and state, labelled as AI-generated. If it cannot be produced, the rest of the page still works.
- [ ] [39,40,41] Change colour, size and variant. Verify price, discounts and offers. Every PIN code can be delivered to; show the delivery estimate.
- [ ] [44,45,46] Read care and storage instructions, reviews with ratings and photos, and applicable cancellation, return and exchange terms.
- [ ] [47,48] Open similar and complementary items. A link shared through a messaging or social app opens the intended product.

### J07 · Verify the maker and craft

- [ ] [42,43] Open a product passport and verify origin, technique, materials, dimensions, process, care and linked maker against its catalog record. Show only the details present.
- [ ] [123] Reopen the matching passport from a purchased item. Passport access requires no loyalty membership.

### J08 · Choose and preview a custom colour

- [ ] [50,51] Eligible items accept a palette shade or colour-picker choice, and every shade is treated as available. Custom colour adds 25% of the product price and 15 days to delivery. Show both before adding to cart. Ineligible items cannot carry a custom colour into the cart. **Later**: producer approval and unavailable-colour handling.
- [ ] [52] Upload a reference image with a known dominant shade. Verify the extracted shade can be selected or changed.
- [ ] [53] Change the shade and verify the preview reflects the new colour while retaining the chosen product and pattern. If the product does not come in that colour, AI generates the preview, for signed-in customers. It says it is an AI render to give an idea of the colour and may not be accurate. Previews are not saved.

### J09 · Configure blouse stitching

- [ ] [54,55] Add stitching to an eligible saree and choose a blouse design, neckline, sleeve style and lining. The stitching charge is ₹799 or 10% of the saree price, whichever is higher. Check a saree below and above ₹7,990. Removing stitching clears its charge.
- [ ] [56,57] Complete one configuration manually and another using saved measurements. Missing required measurements block completion. Special instructions remain attached to the correct item.
- [ ] [58,59] Review and edit colour and stitching before adding to cart. Verify additional charges and revised delivery dates follow the final selections.

### J10 · Ask the AI stylist for advice

- [ ] [21,60] As a signed-in customer, start a styling conversation from home, listing, product and cart pages without losing shopping progress. Guests are asked to sign in. Support chat, stylist messages and image searches share a limit of 20 a day.
- [ ] [61,62,63] Supply an occasion, budget, preferences, location, weather and season. Verify suggestions respect the budget and explain cultural suitability in accessible terms.
- [ ] [67,68] Change the budget in a follow-up. Verify the explanation reflects the new limit and earlier occasion. A fresh session cannot recall the conversation.

### J11 · Build a look with the stylist

- [ ] [64,65] Test an inspiration photo and a wardrobe photo separately. The first returns similar items and the second suggests complementary ones.
- [ ] [66,69] Request a complete outfit. Verify colour and blouse suggestions suit the chosen item and available customisations.
- [ ] [70] Open a recommendation and save it to a wishlist or cart from chat. Require any missing variant or measurement choices before adding to cart.

### J12 · Try on a product privately

- [ ] [73,74] Only signed-in customers aged 18 or over, by date of birth, can try on, up to 5 previews a day. The sixth attempt is refused with the time the limit resets. Show static advice on lighting, posture and photo suitability. Accept file uploads only. Declining explicit consent prevents photo processing.
- [ ] [75,76,77] Generate a preview of the selected saree, in its custom colour if chosen, labelled as an illustration. The preview does not show the blouse design or stitching options; show blouse designs as separate pictures.
- [ ] [79,80] Reuse the photo for another product during the session. Download or share only the selected result on request.
- [ ] [81] Add the tried item to the cart with its selected options. No photo or generated image accompanies the cart item.
- [ ] [82] HandloomHaat does not save try-on photos or previews. Every request to Google turns request storage off. Verify no persistent copies exist in our database, file storage or application logs, and that temporary inputs, outputs and session references are erased on logout, expiry or session end. Google does not use paid-service uploads to improve its products, but may keep them in abuse-monitoring logs for a limited period. The consent notice says so. Customer-exported copies remain under customer control.

### J13 · Save items for later

- [ ] [83] Add and remove a wishlist item. Verify the other saved products remain unchanged. A guest who selects the wishlist heart is asked to sign in, then returns to the same product.
- [ ] [84] Move an item to the cart and back. Verify it leaves the source list only after the destination accepts it.

### J14 · Manage a configured cart

- [ ] [85,86] Add the same product with two measurement sets or colours. Verify two distinct lines retain the correct options.
- [ ] [87,88] Change quantity, variant and customisation on one line, then remove it. The other line remains unchanged.
- [ ] [89,93] Verify item prices, extras, discounts, estimated total and individual delivery dates recalculate after edits.
- [ ] [90,94] Change a price after addition. Verify an alert appears before purchase. A withdrawn product cannot be bought. Complementary suggestions do not alter the cart.

### J15 · Continue shopping across sessions

- [ ] [91] Return to a saved cart in a later session. Verify quantities and configurations persist without try-on data.
- **Later** [92,96]: guest cart and merging it on sign-in.

### J16 · Arrange delivery and gifting

- [ ] [97,98] Check out once with a saved address and once with a new one. Verify a separate billing address does not replace the delivery address.
- [ ] [148] Select "Use my location" to fill city and PIN code, then edit if needed. If permission is refused or lookup fails, manual entry still works.
- [ ] [99] Delivery is free, with one delivery option. Verify no delivery charge is added and the estimated date matches the configured products.
- [ ] [102] Select complimentary wrapping, add a message and hide pricing from the package. Verify fulfilment receives the choices, the total stays unchanged and the buyer still receives a priced invoice.

### J17 · Apply benefits and review the order

- [ ] [100,101] Apply and remove a valid code, reject an invalid code and redeem eligible points within the available balance. Check combinations against PRD-05.
- [ ] [103] Verify the final review shows each variant, customisation, measurement set and quantity against its cart line.
- [ ] [104] Reconcile the payable amount with merchandise, extras, discounts, redeemed points, taxes and delivery. Verify changes recalculate before payment.

### J18 · Pay and recover from failure

- [ ] [105,106] Test simulated UPI, card and net banking. Successful orders show paid status. Cash on delivery is not offered.
- [ ] [107] Simulate failure and retry. Preserve order details, create no duplicate order and deduct rewards only once on success.
- [ ] [108] Verify one unique order ID appears on confirmation and matches order history. Reopening confirmation does not initiate another fulfilment request.

### J19 · Receive confirmation and invoice

- [ ] [109] Verify a simulated email confirmation contains the matching order ID and amount.
- [ ] [110] Download the invoice and reconcile billing details, items, taxes and total with the confirmed order.

### J20 · Follow production and delivery

- [ ] [111,112] Open an order from history. An order with no customisation is packed, shipped and delivered automatically. A customised order waits until the weaver side marks it ready and the AI Customer Support Agent starts packing and shipping (PRD-04).
- [ ] [113] A customised order shows "Being made" until the weaver side marks it ready.
- [ ] [114] Verify each configured milestone generates the corresponding simulated notification for the correct order.

### J21 · Cancel, return or exchange an item

- [ ] [115] Cancel an eligible order and a single eligible line separately. Unaffected lines continue. Explain rejection for an ineligible request.
- [ ] [116,117] Submit eligible return and exchange requests, attaching damage or wrong-item photos. Apply the displayed product policy to customised items.
- [ ] [118] Follow the request through return, replacement or simulated refund. Verify status and applicable amount match support and finance records.

### J22 · Reorder and review purchases

- [ ] [119] Reorder a past purchase using current price and availability. Flag unavailable options before checkout.
- [ ] [120,121] Rate (1 to 5) and review a purchased product with and without photos. Show the average rating and review count. Verify the review belongs to that product and an unpurchased item cannot be reviewed as a purchase.
- [ ] [149] When a product has 3 or more reviews, show an AI "Customers say" summary of 2–3 sentences and 3–4 short tags, labelled "AI-generated from customer reviews". It updates when a new review is added.

### J23 · Join and track membership

- [ ] [124,125] Enrol once. Verify tier, benefits and eligibility rules match the programme and repeat enrolment does not duplicate membership.
- [ ] [126,127] Complete eligible and ineligible purchases. Verify credits, redemptions, transaction history and balance agree with programme rules.
- [ ] [128] Verify progress towards the next tier changes when qualifying activity is recorded.

### J24 · Use member benefits

- [ ] [129] Check available rewards and redemption terms against the member balance and tier.
- [ ] [130] Simulate an approaching expiry and verify the affected points or reward and expiry date appear in the notification.
- [ ] [131] Verify eligible members can access exclusive collections and offers while guests and ineligible customers cannot redeem them.

### J25 · Find help and start a support conversation

- [ ] [136,137] Reach support from storefront, cart and account pages. Guests can browse FAQs and self-service articles.
- [ ] [138,139] A guest who opens support chat is asked to sign in, then returns to the chat. Require sign-in before disclosing order, payment, return or refund information.
- [ ] [122] Open support from an order. Verify the agent receives the selected order context and cannot access another customer's order.

### J26 · Escalate a support issue

- [ ] [140] Request human assistance or simulate a critical case. Transfer the authenticated customer's conversation and relevant context to a human under PRD-06.
- [ ] [141] Attach supporting documents and photos to the correct case. A failed upload allows retry without losing the issue description.
- [ ] [142] Issue one unique ID per submitted ticket. Guests and signed-out users cannot create tickets or request human escalation through any entry point.

### J27 · Track and reopen a ticket

- [ ] [143,144] Verify only the customer's own tickets appear in history and simulated updates match their resolution status.
- [ ] [145] Reopen an unresolved issue after closure. Verify the same ticket retains its correspondence and returns to active handling.

### J28 · Rate support

- [ ] [146] Submit a rating for a completed interaction. Verify it is recorded against that interaction and cannot be submitted against another customer's case.

# HandloomHaat | AI Personal Stylist
Desktop design and implementation guide for Claude Code

Open HandloomHaat-AI-Personal-Stylist.html in a browser. This is an offline interaction model for PRD-01 J10–J11. The preview uses 90 non-exclusive products from the three catalogue batches. It performs local keyword matching, deterministic ranking and colour sampling. No AI provider, image recognition, real weather, authentication, persistent bag or shared daily quota service is connected. The account and entry-point controls represent demo scenarios. Do not ship these fixtures.

## Demonstration

1. Select the Chennai wedding prompt. Change the budget to ₹8,000. Verify that the wedding, city and requested silk remain visible, while alternatives explicitly explain the mismatch. Clear individual preferences.
2. Start a new conversation and choose Style this saree. Mayil plus Noor costs ₹16,350. Try adding without choosing a blouse size, then choose 36. For a stitched saree also select a saved measurement profile. Verify the total and keep prior bag entries when starting a new chat.
3. Compare the same red reference as an inspiration saree and a wardrobe saree. The preview suggests similar-colour sarees first and contrasting blouses second. Use the selector to identify the garment. Try an unreadable file, decline consent and retry.
4. Sign out, select a prompt and return through the simulated sign-in. End the session and verify chat, colour and preferences disappear. New chats do not replenish the demo allowance. Reloading the file resets all preview state.

## First production slice

Read CLAUDE.md, engineering decisions, current schema, PRD-01 J04 and J08–J14, access rules, catalogue rules, customer privacy decisions and the homepage guide. Reuse the existing Next.js shell, permission checks, PDP, pricing, customisation, bag and wishlist. Deliver one authenticated text request with a real catalogue query, checked recommendations, a follow-up, session cleanup and one configured bag action before adding image flows.

### Entry and layout

- Launch the same desktop workspace from home, listing, PDP and cart. Preserve listing filters, scroll, selected SKU, active product and bag state. A dedicated route or full-height panel can share the same component. The offline entry selector models these origins. Keep conversation state in memory while navigating, never in URLs.
- Guest actions prompt the existing customer sign-in and resume a validated destination. Verify authentication before accepting photos or exposing personal context. Respect independent AI consent and photo consent. Offer standard browsing when consent is withheld.
- Use the existing logo, ivory background, peacock actions, parchment conversation panel, sage context and madder labels. At desktop widths allow roughly 41% for conversation, 56% for product recommendations and a 3% gutter. Preserve 4:5 product views. Use semantic controls, accessible conversation updates, Escape, focus restoration and visible progress, stop, retry and empty states.

### Recommendation contract

- Parse the current request and follow-up into occasion, total INR budget, category, collection, fabric, weave, colour, style preferences, existing wardrobe, location, weather, season and cultural familiarity. Ask a short clarifying question when a decision matters. Preserve earlier constraints until changed. Weather is shopper-provided unless an approved external provider is configured. Never invent conditions.
- Retrieve published, authorised, purchasable variants server-side. Apply membership rules before retrieval, image exposure, ranking and counts. Pass a bounded set of current catalogue records to the AI. Require structured output referencing only those product IDs and allowed options. Resolve titles, stock, prices, photography and maker links from current records. Validate all output before display. Never let model output mutate a bag or spend rewards.
- Treat budget as binding for individual suggestions and the combined outfit including selected extras. Use authoritative integer-minor-unit quotes. If nothing matches, explain the constraint. Clearly label alternatives and identify each relaxed preference. Never suggest spending above the limit without an explicit revision.
- Explain why the chosen textile fits, how it drapes, how to wear it, which element to emphasise and what trade-offs apply in the stated weather. Explain unfamiliar terms plainly and avoid presenting dress customs as universal requirements.
- Inspiration uploads retrieve visually similar products by garment type, motif, texture, fabric and colour. Wardrobe uploads identify an owned item and return complementary products only. Confirm ambiguous garment recognition. Do not charge the shopper for the piece they own. The demo compares colours only.
- Provide a complete look with an itemised total and alternatives. Keep a chosen anchor product fixed unless replaced by the shopper. Distinguish included unstitched fabric, paid stitching and a separately priced ready-made blouse. Flag duplicate blouse choices. Only offer eligible customisations. Link into the existing studio for manual measurements and custom shades. Requote on return, including the 25% shade surcharge and stitching charge of the greater of ₹799 or 10% of base.
- Validate sizes, profile ownership and current eligibility before adding any selected piece. Require confirmation, use idempotent writes and ensure one missing option cannot create a partial look. Wishlist and bag actions must not save the conversation or reference images.

### Privacy and limits

- No saved styling chats or style preferences in this release. Keep conversation, photos, embeddings and inferred attributes transient. Do not write them to database chat tables, browser storage, logs, analytics, traces, retained queues or persistent caches. Audit the selected AI provider's retention configuration before enabling photo analysis. Document any provider retention accurately in the consent notice.
- Release image resources after extraction, cancel stale requests and clear transient state on new conversation, explicit end, logout, expiry or session termination. Enforce server cleanup for abandoned sessions. Store only permitted quota counters and explicit shopping actions. Never retain chat content to enforce quota.
- Enforce a shared server-side allowance of 20 messages per signed-in customer per day across stylist, support chat and image search. Use atomic usage accounting, deduplicate retries and show remaining allowance and reset time. Keep virtual try-on separate. Starting a chat or signing back in must not reset the count.

### Ownership and live updates

Marketing & Loyalty Manager controls published UI text, starter prompts, placements, imagery and empty states. Catalog Manager owns product data and variant eligibility. Artisan & Weaver Manager owns attribution. Access Administrator grants permissions. Customers control consent and saved measurements. Inventory all editable fields and delivery tests. Publish changes with the homepage revision mechanism. Invalidate stale recommendations, remove withdrawn products and refresh prices without clearing the conversation. Reconfirm material changes before bag writes.

### Acceptance

Test both photo modes and invalid input, signed-out and expired sessions, the four entry points, lower budgets, no matches, revised prices, unsupported customisation, hidden member products, incomplete configurations, duplicate actions and provider failure. Exercise the 20th and 21st shared requests and two concurrent tabs. Verify retention rules at all storage boundaries. Run repository checks and browser tests before release.

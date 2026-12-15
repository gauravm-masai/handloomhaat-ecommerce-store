# HandloomHaat | Stories, cultural heritage, lookbook and information
Desktop wireframe and Claude Code implementation guide · 15 December 2026

Open HandloomHaat-Stories-Heritage-Lookbook.html. The four sections share navigation and a temporary bag. It starts with the Pramila Meher feature. Switch the preview selector to Guest to test the simulated sign-in interruption. Do not reuse its in-memory bag, demo identity, embedded images, sample text or hash routing as the application implementation.

## First vertical slice

Read CLAUDE.md, engineering decisions, brand and homepage guides, PRD-01 J03, J06–07 and J25, PRD-04 J02–03 and PRD-05. Inspect navigation, placements, ContentPage, media, product eligibility, customer authentication and current routes. Implement a published maker story linked from home to a public maker, eligible product and craft passport. Verify a change appears in an open browser before expanding to the other templates.

| Destination | Suggested integration | Preview coverage |
|---|---|---|
| Stories | /stories and /stories/[slug] | One featured story and five additional stories. Filter by maker, technique and occasion. |
| Cultural heritage | Preserve /weaves and /regions navigation with a shared searchable index and detail route | Six catalogue-backed craft entries, town and state, technique, process, materials, maker and care. |
| Lookbook | /lookbook and /lookbook/[slug] | Four looks, separately photographed pieces, selection, required size, subtotal, bag edits and sign-in simulation. |
| Information | Preserve /our-story, /help and /help/returns. Map other pages to the established route scheme. | About, Contact, FAQs, Shipping & delivery, Cancellations/returns/refunds, Privacy, Terms, AI & photo privacy. |

Use the existing app shell, product view, maker profile, support flow and cart. The preview uses compact dialogs and no checkout. The contact form never transmits data. Existing routes and links must remain valid.

## Data and editorial ownership

- Marketing & Loyalty Manager owns editorial titles, body blocks, taxonomy placement, featured ordering, image references, alt text, lookbook styling notes, component labels and calls to action. Support draft, preview, schedule, publish, pause and withdrawal. Draft edits must not change the public version.
- Weaver and Artisan & Weaver Manager edit shared maker profiles directly under PRD-04 permissions, with audit history. Pull attributed stories and portfolio media from those records. Never imply quoted interviews, provenance evidence or endorsements that the source does not contain.
- Catalog Manager owns product identity, variant, size, base price, eligibility, images and maker relationships. Resolve all product links from stable IDs. Do not type prices into editorial copy. Product photos only illustrate the item described. Identify other styling pieces separately.
- PRD-05 currently calls FAQs and information pages fixed. Apply the subsequent database-driven requirement with fixed page templates and editable content records. Record the change in PRD-05 and the permissions matrix. Proposed ownership is Customer Support for FAQs, contact and service guidance, Marketing for About and layout, and explicitly authorised policy owners for terms, privacy and AI disclosures. Require approved text before publishing policies. The draft wording is a design sample.
- Access Administrator grants scoped permissions. Enforce edit, approval and publish rights server-side. Inventory every visible label, message, field, alt text, empty state and destination with its source, editor and update test.

## Implementation details

Model related products, weavers, taxonomy terms and media as references. Extend existing records only for missing capabilities. Each article needs a unique slug, locale, intro, sections, feature media, linked entities, related articles, revision and publication window. A look needs ordered pieces, optionality, styling text, approved images, variant rules and links. Keep a versioned policy snapshot for each purchase.

Filter publication and audience eligibility before search, counts, media and linked cards. Remove unavailable placements while preserving the rest of the article. Do not leak member-only content. If no pieces remain, keep editorial reading available and explain the shopping state. Resolve unknown or withdrawn slugs through the storefront unavailable template.

Use the approved ivory, peacock, tobacco, parchment, sage and madder tokens with Source Serif and Inter. The desktop feature uses a 53/47 image and text split, three editorial columns, a narrow reading measure and two-column lookbook. Retain product aspect ratios, meaningful alt text, heading order, keyboard focus, modal dismissal and live subtotal announcements.

Carry current selections through sign-in and validate each SKU again on confirmation. Reject missing sizes before adding any selected piece. Add chosen pieces as distinct configured cart lines in one idempotent action. Never add unselected accessories. Show a revised subtotal if a price changes. Link customisation to the existing product studio and use the normal checkout quote for benefits.

Publish revisions and invalidation events together. Reuse the homepage update mechanism across navigation, stories, profile links, heritage, looks, FAQs and product cards. Refresh active tabs immediately, reconcile after reconnect, retain valid filters and protect in-progress form input. Confirmed purchases keep their original terms.

## Verification

- Open the featured story, maker and product passport. Compare attribution and verify the product opens from the matching photograph.
- Search Bandha, combine with Odisha, clear an empty result and return from the craft page. Check all six stories, six crafts, four looks and eight information destinations.
- Evening gathering starts at ₹7,850 for Sandhya and Noor. Deselect Noor for ₹6,400. Re-select and verify a required size blocks addition. Select size 36, add both, check separate lines and change quantity.
- Confirm guests can read all public content and FAQs. Require authentication for order-specific help, ticket creation and bag writes. Never duplicate a submission after sign-in.
- Verify two-tab live edits, draft isolation, campaign expiry, changed attribution, unpublished product, broken media, consent handling and keyboard operation. Run repository lint, type, integration and browser tests before release.

The offline sample uses fictional maker records, original editorial copy based on the supplied catalogue, illustrative catalogue photographs and simulated customer actions. Cultural statements and policy text require editorial approval before public use.

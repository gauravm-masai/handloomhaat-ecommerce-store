# HandloomHaat | Product detail page
Claude Code implementation guide · 15 December 2026

Use HandloomHaat-PDP.html as the offline design reference for PRD-01 journeys covering discovery, product details, personalisation and bag entry. It opens on HH-SAR-001. Back to shop exposes the matching listing. The file is a guest simulation for design review. Keep its embedded images, hash routing, local calculations and copy out of the application.

## First vertical slice

Read CLAUDE.md, the engineering decisions, PRDs 01–06 and the approved brand and homepage guides. Reuse the Next.js layout and the shared PLP read model. Inventory every visible value, editor, owning role, publication permission, query, invalidation path and acceptance test. Start with one product, one manager edit and two open storefront tabs. Close any editor or propagation gaps before proceeding.

| Surface | Authoritative source | Owner and editor |
|---|---|---|
| Title, variant attributes, sizes, measurements, media order, alt text, eligibility, dimensions, care, craft and process | Product, ProductImage, Variant and approved taxonomy | Catalog Manager, product and variant editor |
| Maker story, location, portfolio, maker relationship | Weaver and PortfolioItem with approved associations | Artisan & Weaver Manager, profile and portfolio editor |
| Section order, copy, controls, errors, accessible names, recommendation placements | UiString and scoped published placement records. Extend scope where needed | Marketing & Loyalty Manager, storefront editor |
| Offer validity and discount display | Campaign, Offer and eligibility service | Marketing & Loyalty Manager, offer editor |
| Base price, charges and promised dates | Authoritative variant and server quote services with versioned policy settings | Catalog Manager for price. Confirm policy grants against PRDs before enabling policy editors |
| Returns, cancellation, exchange and configuration exceptions | Approved product policy and support content | Resolve ownership from PRD-06 and access matrix. Prevent publication without required terms |
| Ratings and customer media | Approved Review and ReviewPhoto records | Verified customers and authorised moderation workflow |
| Bag, wishlist, saved measurements and AI quota | Authenticated customer services | Customer-specific access only |

Access Administrator grants separate edit and publish permissions. Audit publication, withdrawal and rollback. No hardcoded product IDs, shopper copy, image URLs, labels, default merchandise, thresholds, fake reviews or business rules in components.

## Route and components

- Resolve the canonical product slug and selected public variant from listing, quick view, hero, search and recommendations. Preserve listing filters, sort, cursor, focused card and scroll on return. Reject unpublished or inaccessible records server-side. Use a safe unavailable state with a route back.
- Share header, footer, design tokens and authentication return handling. Use one h1. Desktop uses 90% page width, a 53% gallery and 42% purchase panel. Keep imagery in a 4:5 frame with contained secondary views. Stack on mobile with a horizontal thumbnail strip. Use Source Serif and Inter, warm ivory, peacock, tobacco, madder and sage tokens.
- Gallery loads the primary image first and defers secondary originals until needed. Preserve the full photograph, descriptive alt text and per-variant order. Support touch, keyboard, Escape, focus restoration, zoom and full-screen navigation. Limit magnification to useful source resolution. Several catalogue secondary views are small squares. Request higher-resolution assets before offering deep zoom.
- Show weave, origin, linked maker, price, offer, approved rating count, narrative and available options. Use SKU-specific measurement rows with units. Never preselect a required size without shopper intent. A selected listing size carries through only if valid. Reconcile all dependent values on variant change.
- Keep the public craft passport independent of loyalty. Include available origin, technique, materials, dimensions, process, care, maker and verified evidence. Link the matching record from order history. Label illustrative media and distinguish maker location from origin. Show only approved review summaries and weave stories.
- Use the approved recommendation placement or eligible ranked alternatives, excluding the current product. The reference ranks by weave, category and fabric. Hide empty sections.

## Configuration and checkout boundary

1. Server quotes use integer minor units, current policies and variant eligibility. Recalculate on every configuration change and reject stale responses. Show the item, each extra, discounts, total and revised date before bag entry. Revalidate on add and checkout. Require acknowledgement of changed terms.
2. Eligible sarees offer stitching at the greater of ₹799 or 10% of base price per PRD-01. Load supported design pictures, neckline, sleeves and lining. Select an authorised measurement profile or collect validated measurements. Support review and editing. Removing stitching clears extras and related configuration.
3. Eligible custom colours use a palette or colour picker, add 25% of base price and 15 days. Label transient signed-in AI colour illustrations. For eligible try-on require sign-in, age 18+, explicit consent, file upload and server-enforced daily limit of five with reset time. Keep blouse designs separate. Never persist preview photos in the bag. Hide ineligible controls and reject forged configurations.
4. Validate Indian PIN format, offer free simulated delivery to every valid PIN and use the same promise as checkout. The reference uses seven days plus five for stitching solely to demonstrate recalculation. Replace with approved fulfilment settings. Display applicable cancellation, exchange and return terms before purchase, including custom-item exceptions.
5. Guests browse, zoom, read the passport and configure. Bag, wishlist and stylist prompt sign-in. Preserve the intended product, variant and non-sensitive configuration through a validated return route. Restore the draft and let the customer confirm the action. Use idempotent bag writes. Never expose another customer’s saved state.

## Publication and verification

Commit published revisions and durable events together. Reuse homepage live subscriptions, scoped cache invalidation and reconnect reconciliation. Refresh affected PLP, PDP, quick view, maker, recommendations and quotes in already-open tabs. Preserve valid selections, announce changes and block invalid purchases. Never include private state in public caches.

- Confirm Aruna changes from ₹18,500 to ₹20,350 and back. Test a qualifying saree below ₹7,990 for the minimum charge. Test a kurta with and without a selected size, invalid PIN, changed delivery date, and Back after a filtered search.
- Verify all gallery views and maker links, focus order, narrow screens, missing media, slow loads, retry, empty reviews and product withdrawal. Compare PLP, quick view, PDP and bag data.
- Exercise access denial, draft isolation, scheduled publishing, two live tabs, dropped connection, price revision during checkout, expired sessions and duplicate submit. Run repository lint, types, unit, integration and browser tests.

The offline preview contains 27 products and 57 SKU rows. It omits live accounts, measurement persistence, actual bag writes, real delivery policies, review feeds, manager screens and database subscriptions. Do not treat preview tests as production acceptance.

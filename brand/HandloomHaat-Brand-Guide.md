# HandloomHaat — Branding and UI Style Guide

**HandloomHaat · Website brand guide v1.0 · Approved 15 December 2026**

A shopper should be able to recognise the weave, locate its origin and meet the maker before deciding what to buy. Let the textile carry the colour. Keep the price, options and delivery promise easy to compare.

## Agreed requirements

| Project discussion | What the interface must support |
|---|---|
| Create Product Vision | Indian handloom sarees and ethnic wear. Make weave, region and maker central. The craft passport, personal stylist and virtual try-on are part of the vision. |
| Create Project Plan | Build custom components one at a time. Test each journey before moving on. Prioritise the working purchase and staff flows before extras. |
| Plan PRDs | Guests can browse and search. Cart, wishlist and interactive AI require sign-in. Return shoppers to the same product after sign-in. Simulate payments, delivery and outbound messages. |
| Review architecture | Use strict TypeScript, Next.js App Router and Tailwind. Render catalogue and product content on the server. Isolate interactive controls and temporary previews in client components. |

**Scope and precedence.** Use the current repository’s `decisions.md` and PRD-01–08 for behaviour, `CLAUDE.md` for build scope and the engineering documents for implementation. Flag conflicts before coding. A feature in the vision does not by itself enter the evaluation build.

**Authenticity.** Use fictional demo makers. Populate the passport only from available origin, technique, material, dimensions, process, care and linked maker fields. Omit absent fields. Do not invent evidence, certificates, seals or awards.

**Pricing and timing.** Stitching requires measurements and costs the higher of ₹799 or 10% of the saree price. Custom colour adds 25% of the product price. Round percentage fees to the nearest rupee. Allow 5 days plus 7 for stitching and 15 for custom colour. Show both as made to order. Prices include tax.

## Approved website identity

The Heritage Monogram, all eight colours and desktop homepage design are final. These replace the earlier wordmark and palette. Use the hex values below as the website source of truth. Typography, spacing, responsive adaptations and component details remain implementation defaults unless a project requirement specifies them.

### Identity and voice

Use the **Heritage Monogram** with the exact mixed-case HandloomHaat wordmark. Preserve the lotus finials, four curls and diamond formed by the crossing threads. Use the horizontal artwork on Warm Ivory in the header and the stacked artwork reversed to Warm Ivory on Peacock in the footer.

Use the approved artwork at its intrinsic aspect ratio. Do not typeset a replacement, trace a screenshot, stretch the mark or add shadows. The header artwork is a transparent raster. Check edges at 1× and 2×. Verify any future SVG against the approved artwork. Give the home link one accessible name, “HandloomHaat home”.

Write like a knowledgeable shopkeeper. Lead with a specific material or detail, then explain its relevance. For example, “The contrast border runs along both edges. Open the detail view to see the weave.” Use that line only when the photograph supports it. Avoid invented artisan quotations, urgency countdowns and generic superlatives.

### Approved primary and secondary colours

| CSS token | Colour | Hex | Website role |
|---|---|---|---|
| `--peacock` | Peacock · primary | #093C3D | Logo, headings, links, primary buttons and footer |
| `--tobacco` | Tobacco · primary | #452517 | Body copy, product names and prices |
| `--parchment` | Parchment · primary | #E4CFAE | Hero copy panel and editorial features |
| `--ivory` | Warm Ivory · secondary | #FCF8EF | Header, catalogue canvas and text on Peacock |
| `--gold` | Antique Gold · secondary | #B28A45 | Decorative hairlines only |
| `--madder` | Madder Red · secondary | #822F26 | Editorial labels and emphasis |
| `--sage` | Soft Sage · secondary | #E3EBE3 | Maker stories and craft panels |
| `--taupe` | Warm Taupe · secondary | #62574D | Metadata, secondary text and field borders on light backgrounds |

**Verified text contrast.** Peacock on Ivory is 11.48:1 and on Parchment 8.02:1. Tobacco on Ivory is 12.95:1. Madder on Parchment is 5.80:1. Taupe on Parchment is 4.63:1 at full opacity. Keep text opaque. Never use Gold for essential information.

### Approved homepage

1. **Header** — Horizontal logo, Sarees, Ethnic wear, Weaves, Regions, Our weavers, Ask a stylist, search, account, wishlist and bag. Respect sign-in and feature availability.

2. **Hero** — Parchment copy panel on the left (40%) and a red and gold saree photograph on the right (60%). Use “THE HANDLOOM EDIT”, “Woven by hand, rooted in place.” and “Discover Indian textiles by weave, region and maker.” The Peacock “Shop by weave” button leads to the weave section.

3. **Explore by weave** — Four textile close-ups labelled Kanjeevaram, Banarasi, Chanderi and Pochampally Ikat. Link to matching catalogue filters and include “View all weaves”.

4. **New arrivals** — Four portrait product cards with wishlist, product name, origin, maker and INR price. Include “Shop all”. Fetch live catalogue records. Mockup prices, people and photographs are illustrative.

5. **Behind the loom** — Weaver photograph on the left and Sage story panel on the right. Include “Meet our weavers” and “Explore by region”.

6. **Footer** — Peacock background, stacked logo and grouped Shop, Discover, Help and Stay in touch links. Include only implemented destinations and working forms.

**Mobile default.** Keep the same order. Collapse navigation into a menu, stack hero copy above the photograph, use two columns for weave tiles and products where space allows, and stack the maker panel. Keep text as HTML. Never ship the mockup as a page image.

## Implementation defaults

### Typography and spacing

Use **Source Serif 4** at 600 for editorial headings and **Inter** at 400, 500 and 600 for shopping controls and body copy. Fall back to Georgia and system-ui respectively. Load only used weights with font swapping. Use tabular figures for totals and right-align amounts in summaries.

| Role | Small screen → desktop, size/line height in px |
|---|---|
| Campaign title | 36/42 → 56/64 |
| Product title or page H1 | 28/34 → 40/48 |
| Section H2 | 24/30 → 32/40 |
| Price | 20/28 → 24/32 |
| Body, fields and buttons | 16/24 |
| Labels and metadata | 14/20 |

Implement type in rem with a 16px reference. Keep prose within 65 characters per line. Use a 4px spacing scale of **4, 8, 12, 16, 24, 32, 48, 64 and 96**. Leave 8px between a label and field, 16px between related controls, 24px between groups and 48–96px between sections. Use 6px control corners, 12px panel corners and shadows only for floating layers.

### Responsive layouts

| Viewport | Catalogue | Product detail |
|---|---|---|
| Below 640px | 16px edges, 12px gaps, two columns. Collapse to one below 360px. Filters open in a sheet. | Gallery above title, price, options and purchase action. Reserve space for a sticky action and device safe area. |
| 640–1023px | 24px edges, 20px gaps, three columns and filter sheet | Stack until 768px, then split evenly if controls fit. |
| 1024px and up | 32px edges, 24px gaps, 240px filter rail and three product columns. Use four at 1280px. | Split gallery and purchase panel 7:5. Keep the panel sticky only if it fits the viewport. |

Centre content within 1440px. On home, pair one textile photograph with a single “Shop by weave” action, then offer region and maker links. At checkout use one form column with an adjacent summary from 1024px. On smaller screens show the total above a collapsible breakdown and again before payment.

### Reusable components and interactions

| Component | Behaviour and acceptance criteria |
|---|---|
| `ProductCard` | Link image and title to the product. Show weave, state, maker and INR price. Give wishlist its own labelled button outside the link. Allow long names to wrap. |
| `FilterPanel` | **Required** filters include weave, state, fabric and price. Keep applied values in the URL. Show count, removable filters and Clear all. Restore scroll on Back. Empty results offer a way to remove filters. |
| `ProductGallery` | Provide thumbnail buttons, previous and next, position text and keyboard zoom. Swipe is optional. Closing zoom returns focus to its trigger. |
| `CraftPassport` | Start with weave, state and maker link. Expand technique, dimensions and care in labelled sections. **Required** access from purchased items without a loyalty gate. |
| `OptionPicker` | Use named radios for colours with a checkmark and outline. Reveal stitching fields with units and inline errors. Keep valid values after an error. |
| `PriceBreakdown` | Show base, separate fees, total and revised delivery together before Add to cart. Reuse in cart and checkout. Announce changes once. |
| `Button` and `Field` | One solid primary action per decision. Outline secondary actions. Use persistent labels, help and error text. Keep button width stable while pending and prevent double submission. |
| `OrderStatus` | Pair a plain-language state with the next available action. Label simulated payment before submission. A failed payment keeps the basket intact and offers retry. |
| `StaffTable` | Keep role-specific actions explicit. Show row-level import errors with field and correction. On narrow screens use labelled rows or a contained scrolling table. |

**Worked example.** A ₹10,000 saree with both options shows ₹1,000 stitching, ₹2,500 custom colour and **₹13,500 total · 27 days** before any other adjustments. Removing stitching leaves ₹12,500 and 20 days. Use this as a test fixture. Render the service quote in production.

**Loading and recovery.** Reserve final image and card dimensions while loading. Ignore stale filter or preview results. On failure retain input, explain what failed and offer a specific action such as “Retry preview”. Keep shopping available if AI is unavailable.

### Photography and generated previews

Use a consistent 4:5 portrait frame, ideally 1200 × 1500px or larger for zoom. Sequence full drape, reverse or alternate view, border, weave close-up, pallu and included pieces where relevant. Use neutral light and consistent white balance. Show full edges in the detail view. Fit square originals without stretching and disable zoom when no extra detail is available.

Describe what each view adds. For example, “Ivory cotton saree with a narrow gold border, shown at the hem.” Distinguish styling garments from included pieces near the purchase action. Use maker portraits with permission and identify fictional demo profiles. Keep marketing copy off photographs.

**Required AI behaviour.** Label generated illustrations beside the image. Keep the original available. Offer the stylist from home, listing, product and cart without losing progress. Support chat, stylist and image search share 20 daily interactions. Try-on requires sign-in, age 18+, explicit consent and an uploaded file, with five previews daily. Show the reset time at the limit. Explain provider retention as specified in PRD-01 J12. HandloomHaat must not persist try-on photos or previews. Do not promise exact colour or fit.

### Accessibility and verification

**Required engineering checks.** Use semantic controls, visible keyboard focus, labelled swatches, actionable inline errors and live cart updates. Keep dialogs keyboard-operable and restore focus on close. Test checkout by keyboard and check overflow at 360, 768 and 1440px. Mobile Lighthouse targets for catalogue and product pages are **85+ performance and 95+ accessibility**. Record actual results separately.

**Proposed acceptance standard.** Target WCAG 2.2 AA. Require 4.5:1 normal text contrast, 3:1 large text and 3:1 essential control boundaries. Aim for 44 × 44px touch targets. Test 200% text resize and 320px reflow. Include a skip link, logical headings and an error summary linking to invalid fields. Keep focused controls clear of sticky bars. Trap focus in modal sheets, support Escape and honour reduced motion. Use 150ms fades for ordinary transitions and no automatic carousel movement.

## Claude Code implementation sequence

1. Read the relevant PRD journey, decisions and engineering sections. Preserve the approved identity and homepage. Flag conflicts and missing artwork. Use the defaults below the homepage specification for unspecified details.

2. Define the eight colours once in global CSS and expose them through the existing Tailwind theme. Map canvas to Ivory, ink to Tobacco, action and focus to Peacock, and muted text to Taupe. Use Ivory focus outlines on Peacock. Pair errors with Madder and explicit text, success with Peacock and a labelled icon. Build shared controls first. Keep business rules on the server.

3. Start with Kanjeevaram silk discovery → product → sign-in return → stitching measurements → cart → simulated checkout → order history. Verify a staff-created product appears in the catalogue. Add later features in project priority order.

4. Run lint, strict type checks, Vitest, the build and Playwright for changed journeys. Use real PostgreSQL integration tests for persistence. Cover ₹7,990 stitching, the worked example, invalid measurements, duplicate clicks, unavailable AI and keyboard checkout.

5. Report the PRD journey, changed components, test results, viewport findings and unresolved decisions. Do not claim accessibility conformance from a Lighthouse score alone.

## CSS reference for Claude Code

```css
:root {
  --peacock: #093C3D;
  --tobacco: #452517;
  --parchment: #E4CFAE;
  --ivory: #FCF8EF;
  --gold: #B28A45;
  --madder: #822F26;
  --sage: #E3EBE3;
  --taupe: #62574D;
}
```

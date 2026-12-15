# HandloomHaat | Product Customisation Studio
Desktop interactive reference for PRD-01 J08–09, PRD-03 J06–07 and configured cart journeys

Use the existing product detail page as the entry point. Reopen the same studio from Edit on a bag line. Preserve the public product slug and SKU, original image, shopping context and return destination. Close without saving must leave the existing line untouched. The wireframe uses a signed-in demo shopper, a temporary bag, two example profiles and a catalogue snapshot of 90 non-member-exclusive products from three repository batches. Never hardcode those records in production.

## First slice

Read CLAUDE.md, current engineering decisions, brand guide, live content contract and PRDs 01–05. Inventory every visible field, editor, permission and refresh test. Build one eligible product from selection to authoritative quote, preview, review, saved bag and edit. Use existing auth, media, catalog, pricing, cart, account and checkout modules.

- Use the global header and brand tokens. Desktop layout pairs a sticky 4:5 photograph with a configuration panel. Keep product name, base price and selected variant visible. Show only eligible steps. Ready items bypass the studio in production. Preserve keyboard focus, accessible swatch names, labelled controls, validation summaries and polite announcements of revised totals.
- Catalog Manager owns Product and Variant eligibility, images, shade options, supported designs, neckline, sleeves, lining, measurement definitions and constraints. Use approved design pictures and alt text. The wireframe uses schematic cuts only. Marketing & Loyalty owns published UI strings, hints, artwork placement and default palette presentation. Use versioned pricing and delivery settings under the appropriate PRD grants. Access Administrator manages permission grants. Customers control private measurement profiles and notes.
- Resolve publication, member visibility, current SKU, eligibility and price server-side before rendering or mutating a line. Never ship hidden products in guest payloads. Use the homepage event and cache invalidation mechanism. Refresh active views immediately after published changes. Preserve valid input. Flag invalid options and require a revised quote before continuing. Confirmed orders keep their configuration snapshots.

## Colour

Allow any palette shade, colour-picker value or dominant colour sampled from a reference image. Let the user edit the result or restore the original. Validate file format and readability, allow retry, discard image bytes and retain only the selected colour value. Never send images to analytics or logs. No producer approval. Do not charge for a reset to the original selection.

The HTML canvas provides an approximate offline tint only. It can alter borders, skin or background. Replace with matching approved SKU imagery where available. For a new shade require a signed-in shopper and applicable consent. Use the selected product and preserve motif, border, texture, pose and background. Label the result as an AI render that illustrates the colour and may be inaccurate. Never save renders. Cancel stale responses after changes. Provide loading, retry, failure and original-image comparison. Do not use virtual try-on as a substitute for a colour render.

## Stitching

Use only supported options. Choose a saved measurement profile by stable ID and version or enter manual measurements. Accept quarter-inch increments and store integer quarter-inches. Apply these PRD-03 ranges on client and server.

| Measurement | Inches |
|---|---|
| Bust | 28–52 |
| Underbust | 24–48, no greater than bust |
| Waist at blouse hem | 22–48 |
| Shoulder | 12–18 |
| Armhole | 12–24 |
| Sleeve length | 2–24 |
| Upper arm | 8–20 |
| Front neck depth | 4–10 |
| Back neck depth | 3–12 |
| Blouse length | 12–18 |

Omit sleeve length and upper arm for sleeveless designs. Require all other applicable fields. Include measuring guidance and special instructions. Only send active values. Removing stitching clears charges, private measurements and stitching notes from the submitted configuration. Validate ownership of saved profiles. Never include measurements in URLs or public caches.

## Quote and acceptance

Compute each extra independently from the base product amount in integer minor units. Use PRD-03 lead times across PDP, cart and checkout, superseding older preview assumptions. Show the full date, extras and total before committing.

| Mayil Kanjeevaram demo | Payable before offers | Delivery days |
|---|---:|---:|
| Original | ₹14,900 | 5 |
| Stitching only | ₹16,390 | 12 |
| Colour only | ₹18,625 | 20 |
| Both | ₹20,115 | 27 |

Colour adds 25% and 15 days. Stitching adds the higher of ₹799 or 10% and seven days. Mandovi Kunbi at ₹3,850 with stitching totals ₹4,649. Extra fees are outside offer and points eligibility. Use configured policy text for made-to-order cancellation and return restrictions.

Review product, SKU, colour, blouse design, measurements, note, delivery and itemised charges. Save only on confirmation. Distinct configurations must remain separate lines. Revalidate cart and checkout against the same quote. Verify the four combinations, price threshold, edited line isolation, file retry, denied consent, removed eligibility, unknown variants, unauthorised profile access and live edits in two tabs. Run repository build, types, tests and desktop browser checks before release.

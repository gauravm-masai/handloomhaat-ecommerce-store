# HandloomHaat | Catalog Management implementation guide

Companion to HandloomHaat-Catalog-Management.html · Desktop · PRD-03 J01–J10

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-03-Catalog-Management.md, PRD-02, this guide and the companion HTML. Inspect the current staff implementation and database before coding. Implement Catalog Management one component at a time, starting with Component 1 below. State acceptance criteria, affected files, migration impact and tests before editing. Follow the repository checkpoints, demonstrate each component and wait for approval before starting the next. Preserve existing catalog records and customer URLs. Do not stage, commit or push.

## Scope and source of truth

Follow decisions.md, engineering/Architecture.md, engineering/Low-Level-Design.md, engineering/Coding-Practices.md and brand/HandloomHaat-Brand-Guide.md. Use PRD-01 for customer behavior, PRD-04 for makers, PRD-05 for membership and marketing, PRD-09 for AI boundaries. The HTML demonstrates interaction and layout. Its 57 sample products, 87 SKUs, images, identities, calculated counts and publication states are fixtures. Load the actual database. Do not seed from the HTML, overwrite existing media or reset the database.

Use the existing staff shell and shared controls. Keep the Soft Sage sidebar, Warm Ivory canvas, Madder Red actions, Peacock headings, Warm Taupe metadata and Antique Gold decorative lines. Use existing global tokens, logo, Source Serif 4 and Inter. Follow the approved spacing, 6 px controls and 12 px panels. Use labeled controls, focus restoration, keyboard-operable dialogs, visible focus, accessible image actions and text status indicators. Check at 1280 and 1440 px and with browser zoom.

## 1. Staff routing, permissions and product directory

- Reuse src/app/staff, src/components/staff, src/modules/staff-auth and src/modules/access. Inspect staff/page.tsx, staff/sign-in/page.tsx and the successful sign-in action for redirects to /staff/access/staff. Apply the shared landing policy in HandloomHaat-Staff-Sign-In-Build-Guide.md. A catalog user must reach the catalog without passing an Access Administrator guard.
- Suggested staff routes under /staff/catalog are products, categories, collections and variants. Add products/new and products/[id] for editing. Keep the internal shell independent of the customer header and footer. Reuse the existing protected session mechanism.
- Check permissions on the server for each read and mutation, including nested fields and direct requests. Map catalog.view to product reads, catalog.edit to content and images, catalog.publish to publication and withdrawal, catalog.price.change to base prices, catalog.collection.manage to collections and variants, and catalog.customisation.manage to personalisation. Protect category changes explicitly under the appropriate catalog management grant. Review the default role map against PRD-03 before adding missing scoped read grants. Marketing may view categories, collections, products and prices. Artisan management may view products, images and variants. Do not grant unrelated access. Deny edits to fields outside the actor’s grants even through a combined form.
- Build the Products table with cover, name, code, weave, fabric, lowest active base price, SKU count, status and edit/view action. Use a stable secondary sort and server pagination. Search name, code or SKU. Combine category including descendants, status, weave, fabric, state and collection using AND. Preserve filters and page when returning from an edit. Support empty, loading, retry, clear filters and access-denied states.

**Verify** with a catalog-only account, a read-only custom role, a shopper and an administrator. Kanjeevaram plus Silk returns only products matching both. No unpublished product appears in public search.

## 2. Categories and collections | J01

Use Category.parentId, Collection and CollectionProduct. Support nested categories, stable identifiers, rename, parent change and product counts. Reject cycles in the server transaction. Require reassignment of products and children before removal. Allow multiple collections per product, with independent membership and ordering. Removing membership must preserve all unrelated records.

The current Category and Collection models have no publication field. Check migrations and the current visibility policy. If still missing, propose an additive migration for the PRD visibility controls, preserving existing live entries. Define how hidden parents affect navigation before implementing. Do not overload Product.status. Refresh navigation, listing and collection reads after successful writes.

**Verify** a product under a child is discoverable through its parent, renaming preserves assignments, a cycle fails, and removal from one of two collections preserves the other.

## 3. Product editor, maker check and media | J02, J03, J10

- Implement Details, Images, Variants & prices, Personalisation and Craft passport as tabs over one edit state. Preserve unsaved inputs across tabs. Warn before discarding changes. Detect conflicting edits before overwrite. Save an incomplete draft with only a name. Generate stable unique product code and slug using existing conventions. Never generate identifiers from row counts.
- Persist category, collections, type, description, craft, weave, state, region, fabric, occasion, dimensions, materials, specifications, technique, process and care. Preserve existing type-specific fields. Distinguish optional details from publication requirements.
- Resolve the linked Weaver from Product.weaverId. Display the maker and origin for verification. If absent, tell staff to save the draft and request linking from the Artisan & Weaver Manager. Refresh the link on reopen and before publication. Catalog staff cannot change maker records or links through this form.
- Reuse src/modules/media processing, storage and delivery. Validate image contents and sizes on the server. Provide progress, retry, alt text, keyboard reorder, independent cover selection and removal. Keep ProductImage positions, roles and variant associations consistent. Use real image derivatives for listing, gallery and zoom. Protect existing published assets during failed uploads. Never persist embedded prototype images.
- For try-on, require a suitable large garment image and product type when enabled. Use the existing try-on image relationship. Resolve references before removing an image. Hide the customer control when disabled.
- Build permission-checked listing and detail previews without making drafts publicly addressable. Show weave, state, fabric and maker in both. Render only present passport data. Flag missing optional fields to staff. Weave and state can support the optional AI story. Generation failure must leave the product and passport available.

**Verify** save/reopen a name-only draft, reorder two photos without changing the cover, change the cover without changing order, and preview with missing optional data.

## 4. Variants and prices | J04

Build the cross-product SKU directory and reuse its editor on the product. One optionless product has one SKU. Validate unique normalized SKUs across products and unique colour/size combinations within each product, including blank combinations. Reject missing, zero, negative and malformed prices. Use exact rupee-to-paise conversion for Variant.pricePaise. Show tax-inclusive INR. Preserve existing variant identities and order references. Retire referenced variants safely. Ready items are always available. Omit inventory counts and stock alerts.

**Verify** changing one SKU’s image and price leaves siblings untouched. Quick view and detail agree. Existing carts flag price changes before purchase. Confirmed order values remain unchanged. Marketing offers never overwrite base prices.

## 5. Personalisation and delivery | J05–J07

Use src/modules/pricing policy and quote services and configured values for previews and checkout. Finance owns rates and support owns delivery settings. The Catalog Manager controls eligibility and supported choices. Replace the prototype’s pipe-separated inputs with editable option lists. Support arbitrary customer shades via palette, picker or reference image without maker approval. Stitching applies only to sarees. Configure designs, necklines, sleeves and linings. Clear unsupported selections independently.

| Selection | Default delivery | Default fee on ₹10,000 |
| --- | --- | --- |
| Ready | 5 days | ₹0 |
| Stitching | 12 days | ₹1,000 |
| Custom colour | 20 days | ₹2,500 |
| Both | 27 days | ₹3,500 |

Compute each fee independently on the chosen variant before discounts. Verify custom colour adds ₹1,000 on ₹4,000. Stitching uses the higher of ₹799 or 10%, rounding percentage charges to the nearest rupee. Check ₹5,000, ₹7,990 and ₹10,000. Combined total on ₹10,000 is ₹13,500 before offers and delivery.

Use the existing customer measurement flow and PRD-03 J07 ranges, quarter-inch steps, underbust rule and sleeveless exceptions. Keep different measurement sets separate in the cart. Disabling a selection invalidates affected carts for review and preserves confirmed orders.

## 6. Publishing and withdrawal | J08

Show all blockers together with links to the relevant tab. Require name, category, cover, weave, state, fabric, linked weaver and at least one valid positively priced SKU. Validate all submitted variants. Optional description, passport details and AI story do not block publication. Apply the same checks to live edits. Validate current permissions and data again at commit. Avoid partial writes.

Reuse src/modules/catalog/visibility.ts and productsFor for membership-aware discovery. Refresh affected lists, product pages, category and collection views, search, recommendations and quick views immediately. Confirm withdrawal, remove from discovery and stylist suggestions, and block old links and cart purchase. Preserve purchased passport and order snapshots. Republish the same record once. Member eligibility and campaign placement remain with Marketing.

## 7. Integration and delivery | J09

Bulk upload stays an owner-only backend script. Do not expose a staff upload screen, route or button. Ensure existing imported records remain editable and that owner re-import retains stable product codes and SKUs. Use isolated fixtures for regression tests. Do not run a live import or reset as a UI test.

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build as appropriate to the component. Include direct permission denial, failed saves, duplicate submissions, stale records and customer regression tests. Report actual results, unresolved dependencies, database changes, affected files, screenshots and a concise demo path. Review the diff and follow CLAUDE.md’s checkpoint.

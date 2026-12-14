# HandloomHaat | Catalog Management

**PRD-03 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

The Catalog Manager prepares products for sale, controls prices, and maintains the information customers use to discover, compare and personalise items. This release covers individual product management and bulk upload, through publication and withdrawal. All prices include tax; the invoice shows the tax separately.

## 2. Roles and boundaries

| Role | Responsibility |
|---|---|
| Catalog Manager | Manage categories, collections, product content, images, variants, base prices, personalisation options and publication. |
| Artisan & Weaver Manager | Maintain maker records and product-to-maker links under PRD-04. The Catalog Manager checks these before publication. |
| Marketing & Loyalty Manager | Manage promotions, campaign placement and member eligibility under PRD-05. These do not change catalog base prices. |

PRD-02 governs combined permissions. PRD-01 governs customer interactions, including search, AI previews, reviews and checkout.

| Permission area | View | Create and edit | Publish and withdraw |
|---|---|---|---|
| Categories and collections | Catalog Manager, Marketing | Catalog Manager | Catalog Manager |
| Products, images and variants | Catalog Manager, Artisan & Weaver Manager, Marketing | Catalog Manager | Catalog Manager |
| Base prices | Catalog Manager, Marketing | Catalog Manager | Not applicable |

Shoppers see only published products. Maker record permissions belong to PRD-04.

## 3. Catalog Manager journeys and acceptance checks

### J01 · Organise the storefront

- [ ] Create a category and subcategory, assign a product and verify it appears under both navigation paths. Prevent a category from becoming its own descendant.
- [ ] Add a product to two collections. Remove it from one and verify the other collection and product remain intact.
- [ ] Rename a category without losing assignments. Require reassignment before removing a category that still contains products or subcategories.

### J02 · Prepare a product for sale

- [ ] Save an incomplete draft, find it by name or status and resume editing. Customers cannot find or buy drafts.
- [ ] Enter a name, description, category, dimensions, materials, specifications and care instructions. Reopen the product and verify the saved values.
- [ ] Upload, reorder and remove images. Set a cover image and verify the listing uses it while product details retain the chosen gallery order.
- [ ] Tag products by craft, weave, state, region, fabric and occasion. Filtering by Kanjeevaram and Silk returns only products matching both attributes.
- [ ] A draft needs only a name. Publishing needs name, category, cover image, weave, state, fabric, linked weaver, price and a SKU. Description and passport details are optional and shown when present.

### J03 · Verify origin and maker details

- [ ] Preview the listing and product page. Both show weave, state of origin, fabric and the linked weaver’s name.
- [ ] Check the craft passport against the linked maker, origin, technique, materials, dimensions, production process and care instructions. Show only the details present and flag missing ones to the Catalog Manager. Missing details do not block publication.
- [ ] Supply weave and state for the optional AI weave story. If generation fails, the product and passport remain available without the story.

### J04 · Manage variants and base prices

- [ ] Create standard colour and size combinations with unique stock keeping units (SKUs). A product without selectable options has one SKU. Reject duplicate SKUs and repeated combinations within a product.
- [ ] Find a SKU and change its price and image. Selecting that variant shows the updated values without affecting other variants. Reject missing, zero or negative selling prices.
- [ ] Change a published price. An existing cart flags the change before purchase. A confirmed order retains the original price.
- [ ] Apply a promotion through PRD-05. Verify the storefront shows the offer and the catalog base price stays unchanged.

### J05 · Delivery estimates

- [ ] Ready items are always in stock. No stock counts, sold-out states or stock alerts are built in this release.
- [ ] Delivery estimates are 5 days for a ready item, plus 7 days for stitching, plus 15 days for custom colour. Verify 5, 12, 20 and 27 days for the four combinations.

### J06 · Offer custom colours

- [ ] Enable custom colour for an eligible product. Accept any shade selected by palette, colour picker or reference image without producer approval.
- [ ] A custom colour or stitched item is built to order.
- [ ] Verify a ₹4,000 product adds ₹1,000 and 15 days for a custom shade. Returning to a standard colour removes both additions.
- [ ] Disable custom colour. New selections are blocked and existing carts with that choice must be updated before purchase. Confirmed orders retain their selections.

### J07 · Offer blouse stitching

- [ ] Enable stitching for a saree and define available blouse designs, necklines, sleeves and linings. Only supported choices appear. Ineligible products cannot add stitching.
- [ ] Verify the higher of ₹799 and 10% of the saree price applies per stitched saree. Prices of ₹5,000, ₹7,990 and ₹10,000 produce fees of ₹799, ₹799 and ₹1,000 respectively. Percentage charges are rounded to the nearest rupee.
- [ ] Configure stitching and custom colour together. Removing stitching clears only its charge and associated options. Different measurement sets remain separate cart lines for the same SKU.
- [ ] Calculate stitching and custom colour fees separately on the variant's base price before discounts. A ₹10,000 saree with both totals ₹13,500 before offers and delivery.
- [ ] Collect these measurements in inches, in steps of 0.25. Block stitching if a required field is missing, outside its range, or underbust exceeds bust.

| Measurement | Accepted range (inches) |
|---|---|
| Bust | 28 to 52 |
| Underbust | 24 to 48 |
| Waist, where the blouse ends | 22 to 48 |
| Shoulder, tip to tip across the back | 12 to 18 |
| Armhole, round | 12 to 24 |
| Sleeve length (not needed if sleeveless) | 2 to 24 |
| Upper arm, round (not needed if sleeveless) | 8 to 20 |
| Front neck depth | 4 to 10 |
| Back neck depth | 3 to 12 |
| Blouse length, shoulder to hem | 12 to 18 |

Show a short instruction beside each field. The ranges catch typing mistakes and are not a tailoring standard.

### J08 · Publish and withdraw products

- [ ] Block publication until name, category, cover image, weave, state, fabric, linked weaver and at least one validly priced SKU are present. List missing items together.
- [ ] Publish a complete product. Verify it can be discovered through category, collection and search, subject to member access rules. Check the same variant price and availability in quick view and product details.
- [ ] Unpublish the product. Remove it from discovery and stylist recommendations, block purchase through old links and carts, and preserve order history and purchased passports.
- [ ] Republish after correcting missing data. Verify the original product returns once with current prices.

### J09 · Bulk upload

- [ ] A backend script, run only by the project owner, loads a CSV file and an image folder. No screen or staff role can run it. Each row is one SKU; rows sharing a product code form one product.
- [ ] Columns cover product code, SKU, name, description, category, collection, member-only, weave, state, region, fabric, occasion, colour, size, price, dimensions, materials, care, technique, production process, weaver code, image file names, try-on image file name, and whether stitching, custom colour and try-on are allowed.
- [ ] A separate weaver file gives each weaver code, name, location, craft specialities and story.
- [ ] Run a sanity check: required fields present, price above zero, unique SKU, known weaver and images found. Report every failing row with its reason; it is not loaded.
- [ ] Products passing the check are published and live immediately, with no draft step.
- [ ] Running the same file again updates by product code and SKU and creates no duplicates.
- [ ] Load at least 100 products. Test data includes 10 fictional weavers.

### J10 · Prepare a product for try-on

- [ ] Mark a product as eligible and choose its try-on image. Ineligible products show no try-on option.
- [ ] The try-on image is a clear, large picture of the garment. The product type tells the preview how to drape or fit it.

## 4. Agreed decisions

- **Combined charges.** Both fees are calculated independently on the selected variant's base price before discounts.

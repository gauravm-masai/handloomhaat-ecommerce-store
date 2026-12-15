# Listing and product page content inventory

Where each visible thing on `/products` and `/products/[slug]` comes from, who owns it (PRD-02 to PRD-05) and how a change reaches the page. Pages are read on every request, so a change is live on the next load. Manager screens are not built yet; until then rows are edited in the database.

| Visible item | Table and field | Owner | To check a change |
| --- | --- | --- | --- |
| Every label, heading, message, aria name (`listing.*`, `pdp.*`) | `ui_string` | Marketing and Loyalty | Edit a text, reload |
| Product name, description, weave, state, fabric, occasion, craft, care, technique, process | `product` | Catalog Manager | Edit, reload both pages |
| Price, colour, size, size measurements | `variant` | Catalog Manager | Change a price: card, quick view, product page and quote all follow |
| Photographs and alt text | `product_image` | Catalog Manager | Reorder |
| Stitching and custom colour offered, stitching choices | `product.stitching_allowed`, `stitching_options`, `custom_colour_allowed` | Catalog Manager | Switch off: the control disappears and the server refuses a forged request |
| Stitching minimum, stitching and custom colour percentages, delivery days | `setting` (`pricing.*`, `delivery.*`) | Finance Manager (percentages), Human Support (days) | Change a percentage: the fee on the page and in the quote change |
| Price band boundaries, page size | `setting` (`listing.priceBoundsInr`, `listing.pageSize`) | Marketing and Loyalty | Add a boundary |
| Weave heading text | `taxonomy_term.description` | Marketing and Loyalty | Edit a weave description |
| Collections in the selector | `collection`, `collection_product` | Catalog Manager | Add a product to a collection |
| Maker name, place, story, study photograph | `weaver`, `portfolio_item` | Artisan and Weaver Manager | Edit the story |
| Rating and review count | `review` (visible rows) | Customers, moderated | None exist yet, so nothing is shown |

## What the code still owns

Which filters exist and their order (`FACET_KEYS`), how a filter combines (OR within, AND between), sort rules, the size order S to XL then numbers, the PIN format, and the rounding rule for fees (LLD section 6).

## Gaps and dependencies

- **Add to bag** checks the size and custom colour, then says the bag is not open. Sign-in, bag and measurement capture are the next items. The wishlist heart is left out for the same reason.
- Quick view, the gallery and the quote work without sign-in, as the guides require.
- The banner photograph is a second photo of the first result. A manager-chosen banner per context needs a new placement scope.
- Facet order and which facets show are in code; a manager editor for them is not built.
- No live push to open tabs, and no revision tracking: out of scope for this build.
- `/weavers/[slug]`, `/search` and the weave pages that cards and menus link to are not built.
- A missing product returns the "not available" page with a `noindex` tag but HTTP status 200, because Next streams the page before the lookup can fail.
- Try-on and AI colour previews are hidden: the AI features are not built.

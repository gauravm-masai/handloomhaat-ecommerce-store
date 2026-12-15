# Homepage content inventory

Where every visible thing on the homepage comes from, who owns it (PRD-02 to PRD-05) and how a change reaches the page. A change is live on the next load. Manager screens are built next; until then the rows are edited in the database.

| Visible item | Table and field | Owner | Shown on | To check a change |
| --- | --- | --- | --- | --- |
| All labels, headings, buttons, aria names, messages | `ui_string` (key, text, href) | Marketing and Loyalty | Header, footer, every section | Edit a text, reload |
| Header menu, mega-menu columns | `nav_item` (HEADER). Columns with a `source` list live weaves, fabrics, occasions, categories or collections | Marketing and Loyalty | Header | Hide an item, reload |
| Picture beside a menu's columns | `nav_item.media_id` to `media_asset` | Marketing and Loyalty | Header menus | Change the picture |
| State marker positions on the map | `taxonomy_term.map_x`, `map_y` (states) | Marketing and Loyalty | Regions | Move a marker |
| Footer groups and links | `nav_item` (FOOTER) | Marketing and Loyalty | Footer | Edit a link, reload |
| Section order and visibility | `home_section` | Marketing and Loyalty | Home | Move a section, reload |
| Hero slides: headline, body, two actions, story, dates, pause, pin | `hero_slide` | Marketing and Loyalty | Hero | Pause a slide, reload |
| Hero picture, alt text, focal point, credit | `media_asset` | Marketing and Loyalty | Hero | Change the focal point |
| Fallback hero | `hero_slide` where `fallback` | Marketing and Loyalty | First visit, or when nothing else is valid | Pause all other slides |
| Weave, fabric, occasion, state, colour wording and picture | `taxonomy_term` (kind, name, description, media, position, visible) | Marketing and Loyalty for wording; Catalog Manager owns the values on products | Menus, weave tabs, occasions, regions, colours | Edit a description |
| Which four weaves and fabrics lead | `placement` slots `home.weaves`, `home.fabrics` | Marketing and Loyalty | Weave panel | Reorder, reload |
| New arrivals | `product` published date | Catalog Manager | In the shop | Publish a product |
| Editor's picks | `placement` slot `home.editors-picks` | Marketing and Loyalty | In the shop | Swap a pick |
| Category tiles | `placement` slot `home.categories` plus `category` | Marketing and Loyalty | Categories | Add a slot entry |
| Stylist band picture | `placement` slot `home.stylist` (a product) | Marketing and Loyalty | Stylist band | Change the product |
| Occasion, region and colour panels | Derived from `product`, `variant`, `weaver` and the terms above | Catalog Manager | Panels | Change a product's occasion |
| Maker story | `placement` slot `home.maker` (a weaver) plus `weaver` and `portfolio_item` | Artisan and Weaver Manager | Behind the loom | Edit the weaver's story |
| Product name, price, photos, maker on every card | `product`, `variant`, `product_image`, `weaver` | Catalog Manager | All cards | Change a price: one edit, every card |
| Newsletter sign-ups | `newsletter_subscriber` | none (write only) | Footer | Subscribe, see the row |

## What the code still owns

Component layout, keyboard behaviour, focus handling, the 8 second slide time, the cookie name and the link address patterns in `src/modules/content/links.ts`.

## Gaps and dependencies

- Manager screens and publish permissions: next item.
- Wishlist, quick view, search overlay, recently viewed, bag counts and the stylist need features or artwork that do not exist yet.
- Live push to open tabs and revision tracking: out of scope for this build.
- The India outline is an illustration: it has no state shapes and has not been checked against the Survey of India.
- Menu pictures reuse hero pictures until dedicated ones are supplied.

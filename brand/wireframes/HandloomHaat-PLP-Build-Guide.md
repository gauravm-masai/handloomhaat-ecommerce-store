# HandloomHaat | Shop & Discover
Implementation guide for Claude Code · 15 December 2026

Use HandloomHaat-PLP.html as an offline visual reference. Its 27 products, 57 SKU rows, 54 views and maker names come from data/catalog. Images are catalogue illustrations. The preview runs as a guest and uses local sample UI strings. Keep embedded data, image bytes and preview logic out of production.

## First implementation slice

Read CLAUDE.md, the current engineering decisions, PRD-01 through PRD-05, brand guide and homepage live-update contract. Reuse the existing Next.js layout, global navigation, footer, auth and brand tokens. Inspect current schema, permissions and manager screens before adding tables. Inventory each visible field, its editor, draft/publish actions, read query and change test. Start with a published category, its banner, product cards and editable strings. Verify one manager edit through an already-open guest tab before expanding.

| Content | Owner and proposed editor | Source and delivery |
|---|---|---|
| Breadcrumb labels, headings, prompts, aria labels, loading, empty, error and sign-in copy | Marketing & Loyalty Manager, storefront strings | UiString by locale and surface. Validate required keys before publishing. |
| Navigation, contextual banners, alt text, featured order and schedule | Marketing & Loyalty Manager, navigation and placements | NavItem, Placement, MediaAsset and approved campaign references. Extend placement scope for listing contexts if needed. Hide missing optional artwork. |
| Taxonomy, category hierarchy, collections, facets, prices, variants, availability, eligibility, photos | Catalog Manager, catalogue and taxonomy editors | Category, Collection, CollectionProduct, TaxonomyTerm, Product, Variant and ProductImage. Add editable facet configuration including order and price boundaries if absent. |
| Maker identity, origin and approved profile links | Artisan & Weaver Manager, maker profiles | Weaver and authorised product associations. Distinguish weaving origin from maker residence. |
| Ratings, wishlist and stylist | Respective customer and service workflows | Approved Review aggregates shared with PDP, session-scoped WishlistItem and authorised chat service. Never fabricate reviews. |
| Grants | Access Administrator | Separate edit and publish permissions. Enforce on server and audit revisions. |

## Shared route and behaviour

Use one proposed /shop route with stable query parameters for category, collection, q, weave, fabric, colour, state, region, craft, occasion, size, artisan, price, sort and cursor. Align with existing routing conventions. Resolve homepage links to this route, retaining direct product links for shoppable heroes. Use public slugs and repeated facet parameters. Restore filters, order, loaded pages, scroll and focus on Back. Reset cursor after input changes.

1. Render global shell, breadcrumb, one h1 and contextual banner. Use approved placement for the active context. Search takes title precedence over collection and category. Do not rotate imagery when sorting. The preview uses a matching back-view photo as a stand-in.
2. Render count, collection selector, sort, removable filters and clear action. Use OR within a facet and AND across facets. Match size, colour and price on the same eligible SKU. Include category descendants. Count distinct products. Use integer currency units per schema. Show the matching variant photo and price. Respect membership rules before calculating counts or returning assets.
3. Use published ranking with stable product ID tie-breaker. Provide ascending and descending price and alphabetical order. Debounce search, cancel superseded requests and retain only the latest response. Use indexed queries, batched maker and rating joins, cursor pagination and an accessible load-more control for larger catalogues.
4. Use warm ivory, peacock, tobacco, madder and antique gold tokens. Use Source Serif and Inter from the app. At wide sizes use a 90% container, 210px facet rail and three columns of 4:5 images. Reduce to two columns and collapse facets on phones. Preserve visible keyboard focus, touch targets and native form labels. Use responsive image sizes and reserve dimensions.
5. In production link image and title to the PDP with selected variant. Keep a separate quick-view button available on focus and touch. Show matching details, approved rating and count when available, alternative image, size options, wishlist and full details link. Escape closes the dialog and restores focus. The standalone reference opens quick view in place of a PDP.
6. Guests can browse and search. Wishlist and stylist actions open the shared sign-in flow with a validated return route and pending action. Resume once after success. Pass current filters to the stylist with consent and enforce shared usage limits. Never cache personal state in public results.
7. Use aspect-ratio skeletons while loading. Announce counts politely. On zero results offer individual filter removal and clear all. On failure keep filters and show retry. Handle withdrawn products in open dialogs immediately.

## Live delivery and release checks

Commit published changes and a durable change event together. Invalidate affected product, maker, taxonomy, placement, UI and listing caches after commit. Use the homepage subscription mechanism or implement server-sent events with revision IDs and reconnect reconciliation. Refetch the current query and affected open dialog without clearing filters or moving focus. Reconcile on tab resume. Keep drafts private. Apply the same flow to unpublish, scheduled changes and rollback. Revalidate commercial facts before bag operations.

- Test Kanjeevaram plus Silk against Aruna. Test size combinations, price boundaries, multiple selections, no matches, reset, malformed URLs, guest restrictions and membership visibility.
- Compare card, quick view and PDP price, variant, maker, rating and imagery. Confirm keyboard dismissal, Back restoration and mobile touch operation.
- In two open clients change price, maker name, banner, UI label and publication status through authorised screens. Verify each update without reload, including dropped-connection recovery. Verify forbidden edits fail and drafts remain invisible.
- Run repository type, lint, unit, integration and browser checks. Report any missing editor, failed propagation or incomplete integration before release.

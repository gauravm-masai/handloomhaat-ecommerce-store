# HandloomHaat | Our Weavers
Desktop directory wireframe and implementation guide for Claude Code

Use HandloomHaat-Our-Weavers.html for interaction review. Implement the directory at /weavers in the existing Next.js application alongside /weavers/[slug]. Reuse the shared public header, navigation, footer, error boundary, loading state, profile route and product pages. The standalone preview uses a compact shell and product summaries to demonstrate navigation.

## Data and scope

The wireframe reads an offline snapshot of Batch02 (57 products), Batch03 (23) and Batch04 (20), deduplicated by product code. Ten member-only products are excluded before packaging. The snapshot shows 25 fictional weavers, 19 states and 90 guest-visible products. WV006 has a portrait from the repository. Remaining makers use their own textile studies. The preview does not change the catalogue or import records. Do not seed counts or identifiers from the preview. Resolve the live figures from published data.

Read CLAUDE.md, the engineering decisions, PRD-01 J03 and J07, PRD-04 J02–03, PRD-05, the homepage publishing contract and the weaver profile guide. Start with a public query, manager-configurable feature and one end-to-end update from a maker edit to two open browser tabs.

## Desktop composition and behaviour

1. Add Our Weavers to configurable navigation. Link the homepage directory CTA to /weavers. Individual maker names and featured portraits continue to the canonical profile. Use breadcrumbs back to Home and back to the directory.
2. Use the global container, warm ivory canvas, peacock headings, tobacco body, madder labels and parchment introduction. Use Source Serif and Inter tokens. The introductory panel is 52% copy and 48% imagery. Overlay a readable maker name, weave and location on the approved feature image. Make the full feature a link with a visible focus ring. Use a text-only introduction if no valid placement exists.
3. Show distinct maker, maker-state and eligible product totals over the full directory. Show the filtered maker count separately. Count a product once regardless of sizes or SKUs. Cards show all eligible pieces by that maker, even when a weave filter found the maker.
4. Search names, towns, states, specialities, eligible weaves and techniques. Match all words case-insensitively. AND search with exact state and weave filters. Build state choices from public profiles and weave choices from eligible product taxonomy. Do not turn a generic technique into a weave. Sort name A–Z by default. Offer reverse name, state then name, and visible product count descending then name. Resolve final ties by stable maker ID.
5. Use a three-column grid with generous gutters and an optional compact list. Each card has one link, a portrait or textile study, location, name, specialties and piece count. Never use a product model as the weaver. Show an honest empty portfolio fallback. Keep public profiles without pieces accessible. No follow, message or direct-contact controls.
6. Announce result counts politely and expose view toggle state. Use a clear action and a no-match recovery button. In production persist query, state, weave, sort and view in validated URL parameters. Restore scroll position and keyboard focus after returning from a profile. The preview preserves filters during in-file navigation only.
7. Link eligible products to the actual PDP. Resolve the byline, profile, listing and craft passport from one maker relationship. Preserve purchased snapshots after a product is unpublished.

## Ownership and updates

| Source | Editor and rules |
|---|---|
| Weaver and PortfolioItem | Linked artisan for their own profile or Artisan & Weaver Manager. Save profile changes immediately without a separate approval. Audit actual editor, time and changes. |
| Product attribution, publication, variants, imagery and taxonomy | Catalog Manager. Apply audience eligibility before aggregation, search, related cards and image delivery. |
| Feature placement, heading, description, links, labels, accessible names, sort labels, empty and error messages | Marketing & Loyalty Manager using published placement and UiString records. Do not override maker facts. |
| Grants | Access Administrator manages separate permissions for relevant editor operations. |

Inventory every visible field and corresponding manager editor, permission and live test. Exclude contact details, logins, earnings, orders and job records from public payloads. Use the homepage revision and event mechanism. Invalidate affected public and membership-specific caches after commit, refresh open views, preserve valid filters and reconcile after reconnect. Never ship hidden member-only products in guest data.

## Acceptance

- From a fresh guest view, search Bandha and select Odisha and Sambalpuri Ikat. For the supplied snapshot expect Pramila Meher. Open her profile, then return with filters preserved.
- Switch views, change ordering, enter a nonsense query and clear filters. Verify keyboard access, singular and plural counts and meaningful media alternatives.
- Test missing artwork, no products, unavailable featured weaver, loading, errors and retry. Check guest and member counts separately.
- Correct attribution, edit a story, reorder portfolio assets and withdraw a product. Verify updates across directory, profile, homepage, listing and PDP without refresh. Confirm private fields never appear.
- Run repository lint, type, integration and browser checks. Keep catalogue consolidation and migration separate from this work.

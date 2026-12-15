# HandloomHaat | Public weaver profile
Claude Code implementation guide · 15 December 2026

Use HandloomHaat-Weaver-Profile.html as an offline visual and interaction reference for PRD-04 J02–03, PRD-01 J03 and J07, and PRD-05 eligibility. It opens on Pramila Meher. Behind the loom reproduces the featured entry point. The directory, product summaries and passports demonstrate cross-links. Retain the full storefront shell, PDP, bag and checkout in the app.

## Catalogue reconciliation

The repository CSV has 27 products. The combined Batch02 CSV snapshot has 57 products and 25 fictional makers. The public preview includes 53 products after removing four member-only products before serialisation. It uses the later repository WV006 portrait and alt text. Do not append both snapshots, overwrite newer profile edits or import data as part of the page build. Use the connected database. Compare by weaver code, product code and SKU before any separate import. All sample imagery is illustrative. Never create biographies or claim credentials from a product photo.

## First vertical slice

Read CLAUDE.md, current engineering decisions, PRDs 01–05 and brand and homepage guides. Inspect src/components/home/MakerStory.tsx, the storefront home module, weaverHref and the current Prisma schema. Implement the existing /weavers/[slug] destination with a server-rendered public query. Support /weavers as a searchable directory, preserving filters and scroll on Back. Keep the first slice independent of optional artisan sign-in.

1. Resolve one maker by stable unique slug. Select only public name, location, state, specialities, story, ordered portfolio media, captions, alt text and public product references. Never send the complete Weaver relation tree. Exclude login, contact, order, job, payment and earnings data from HTML, JSON, metadata and analytics.
2. Route the featured homepage name and maker CTA through the selected placement's weaverHref. Retain the separate regional CTA. Link the PDP byline, maker panel and public passport to that same canonical maker. Listing attribution must resolve the same relation. No fixed maker codes or product ordering in components.
3. Reuse the PLP publication, membership, availability, media and price query. Group SKUs by product. Apply eligibility before fetching related content, counting, ranking or serialising. Use an audience-safe cache key. Never expose restricted names, prices, photos or counts to guests. Keep purchased passport access independent of public product visibility and loyalty. Preserve immutable order attribution.
4. Show the maker story and technique list, then eligible products, craft notes, the portfolio and discovery links. Scope process and materials to the displayed product. Use approved textile studies when no portrait exists. Keep catalogue views distinctly labelled and separate from artist-uploaded work. Pick a configured portrait or the first suitable ordered portfolio image. Missing media must never imply another person is the maker.
5. Use the existing PDP and full gallery on card selection. Preserve current product and maker context across navigation. Related makers may prioritise the same state, then stable directory order, excluding the current maker. Hide empty optional sections. A maker with no eligible products retains the public story and portfolio with an appropriate empty state. Unknown slugs return a useful 404 with a directory link.

## Ownership and immediate updates

| Content | Source and edit authority | Verification |
|---|---|---|
| Name, location, state, techniques, story and ordered media | Weaver and PortfolioItem. Artisan & Weaver Manager or the linked artisan for their own record | Save immediately without separate approval. Audit actual editor, time and changed fields. Deny cross-artisan edits. |
| Product attribution, publication, variant price and facts | Catalog Manager using Product, Variant, ProductImage and authorised maker relationship controls | Correct a link and refresh old and new profiles, PLP, PDP and current passport. |
| Placement, headings, button labels, captions outside the portfolio, empty states, accessibility copy and discovery rules | Marketing & Loyalty Manager through published UiString and placement records | Inventory keys, locale, editor and publish grants. Draft placement changes remain private. |
| Membership visibility | Catalog eligibility and Marketing & Loyalty rules | Test guest, nonmember and eligible member independently. |
| Access grants | Access Administrator | Enforce server-side permission and ownership checks for each write. |

Reuse the homepage live delivery mechanism. Commit profile changes, audit record and revision event together. Invalidate maker, directory, feature, product and passport caches. Refresh already-open affected views immediately, preserving focus, filters and gallery position where valid. Reconcile after reconnect and handle conflicting versions without silent overwrite. Keep media references and captions consistent when reordering or removing assets.

## Visual and interaction checks

Use the approved ivory, sage, parchment, peacock, tobacco and madder tokens, Source Serif and Inter. Use the global container. The desktop hero pairs roughly 53% image with 47% copy. Stack on phones. Keep 4:5 garment images, natural editorial crops and a compact layout for one or two products. Avoid stretching low-resolution files. Use responsive sizes and lazy-load below-fold media. Provide descriptive alt text, visible focus, accessible dialog labels, Escape, arrow keys, focus restoration and reduced motion.

- Follow featured story → public profile → product → craft passport → same maker. Test links from multiple products and the directory.
- Search by maker, place and technique, combine with a state, clear filters and recover from no results.
- Verify empty, one-product, many-product, missing portrait, missing optional facts, unpublished and restricted cases.
- Confirm edits propagate in two open tabs and that previous purchases retain passport access after unpublishing.
- Run repository lint, type, unit, integration, accessibility and browser tests. The offline preview does not verify production authorization, persistence or real-time refresh.

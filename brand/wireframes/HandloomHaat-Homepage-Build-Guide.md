# HandloomHaat desktop homepage
## Design decisions and implementation guide for Claude Code

15 December 2026 · Companion to [HandloomHaat.html](https://chatgpt.com/library?file_id=libfile_fde3_f-1fde01f6c58c8191937424281a7b83f9_1b5e241f98408191a37bf55e0bcf3aa3&account_id=personal)

The homepage should help a shopper recognise a textile, understand who made it and reach the right product. Lead with photography and craft. Keep search, prices, variants and the bag easy to find.

**Scope** — Desktop homepage and the entry points to existing shopping journeys. Mobile and tablet redesigns are outside this build. Preserve existing small-screen behaviour and accessibility. The companion HTML is a standalone interactive reference with embedded illustrations and browser-local state. Rebuild it as components in the existing app. Do not embed it, import its base64 images, copy its browser storage model or use a screenshot as the page.

## Mandatory content and live-update contract

This requirement overrides static examples, fixed ordering, fallback copy and the initial header-only prompt below. The current HTML is a snapshot. No production database connection, manager interface or live propagation is implemented by that file. Treat every sample value in this guide as initial database content or a visual reference.

**First work item for Claude** — Before implementing any shopper-facing component, inventory every visible field in the prototype and existing shell. Map each to its database source, owning role, edit/publish permission, manager screen, affected storefront surfaces and refresh test. Report gaps. Implement the first agreed slice end to end, including manager editing and live delivery. Do not ship a static placeholder pending a future manager screen.

### Source and ownership

Use PRD-02 through PRD-05. The following assignments for global navigation, UI text and site settings extend the existing role descriptions and are proposed defaults. Record them explicitly in the permission matrix.

| Owner | Authoritative editable records |
|---|---|
| Marketing & Loyalty Manager | Header and footer content, logo asset references, navigation trees and labels, section headings, ordering, visibility, CTA text and destinations, approved imagery and alt text, hero campaigns, scheduling and pins, curated placements, occasion edits, editorial stories, styling prompts, offers, help links, newsletter copy, empty states, validation and accessibility text. |
| Catalog Manager | Products, variants, images, prices, category and collection membership, weave, fabric, colour, occasion, state taxonomy, eligibility and publication. Marketing selects references and placement order without overriding these facts. |
| Artisan & Weaver Manager | Maker profiles, biographies, locations, cluster information, portfolio assets, provenance and product links. Respect authorised artisan edits to their own records. |
| Access Administrator | Role grants and action permissions. Editing content and publishing it are distinct permissions. No blanket content ownership. |

Customer-specific counts, history and recommendations derive from authorised customer records and published rules. Keep commercial calculations with the owning business module. Managers must not edit individual customer state through the homepage editor.

- Store all authored text, including navigation, button labels, tooltips, form messages and accessible names, in versioned database records. Store media metadata, asset IDs, focal points and URLs in the database. Media bytes may reside in managed storage. Do not embed artwork or production copy in components.
- Keep component rendering, accessibility mechanics, approved styling tokens, permission checks and validation logic in code. Resolve content via stable keys and typed references. Never hardcode product IDs, featured lists, slide text, default weaves, maker selection, links, section order or fallback messages. Provide manager controls for these values. Use validated component types and allowed destinations.
- Seed approved initial content once via a repeatable migration or import. Never overwrite manager edits on restart or deployment. The approved fallback hero is a published database record. Hide missing optional placements. Retain a valid last published version on transient failure only where its eligibility remains verified. Never resurrect withdrawn products or stale prices.
- New arrivals uses current product publication data. Editor’s picks uses managed placements. Colour, region and weave views query eligible catalogue records. One change to a source record must propagate to every reference without retyping content or republishing unrelated sections.

### What immediately means

1. Save draft and preview remain private under PRD-05. A permitted live edit becomes effective on successful commit. For a versioned draft, Publish is the effective change. Scheduled changes take effect at the scheduled instant. A withdrawal takes effect immediately. Never require a second publish for already-live source data.
2. In one transaction validate permissions, references, eligibility and expected version, write the change, audit actor and revision, and persist a durable change event. Prevent conflicting updates from silently overwriting newer versions.
3. After commit, invalidate affected server, route, image and CDN caches. Use versioned media URLs. Ensure subsequent reads see the committed revision, including direct visits and search results. Do not rely only on a cache TTL, build, restart or manual refresh.
4. Notify open storefront tabs through a live channel such as server-sent events. Send revision and dependency identifiers only. Re-fetch affected data under the shopper’s own permissions. Preserve focus, scroll, filters and unrelated bag state. Immediately disable invalid purchase actions and reconcile outdated variants or prices. A pinned session must not conceal an edit or withdrawal.
5. On reconnect, resume or compare revisions and fetch missed changes. Retry failed deliveries and surface propagation failures to staff. Revalidate price and eligibility on the server at purchase. Keep confirmed order snapshots unchanged.

**Proposed measurable target**, pending owner confirmation, is fresh data on the first post-commit read and an automatic visible update within two seconds in a connected storefront tab under normal conditions. Measure from commit to rendered change. Record actual latency and failures. Offline tabs catch up on reconnection.

### Release tests

Use separate manager and shopper browser contexts with warmed caches. Keep the shopper page open without refreshing. For each change assert the database revision, existing shopper tab, new visit and relevant listing, quick view, product and bag surfaces.

- Edit a draft headline and verify no public change. Publish it, replace the image at the same placement, reorder sections, update a menu link and withdraw the campaign. Verify each effective revision, including scheduled activation and expiry.
- Change a product price once and verify every placement and the existing bag. Withdraw a featured item and confirm immediate removal from discovery, search and recommendations without disturbing other products.
- Edit a maker name and portfolio image once. Verify the maker story, cards, regional view and passport. Verify Marketing cannot change price and Catalog cannot publish a campaign. Test denied server writes directly through integration tests.
- Disconnect and reconnect the shopper, publish two revisions rapidly and verify the newest wins. Verify an editor without publish rights cannot expose drafts. Check production components for literal shopper-facing strings, embedded data arrays and missing manager controls.

The homepage is incomplete until these checks pass. Report measured results separately from intended behaviour.


## Start here

Open the repository at `D:\Masai\GIT Repository\handloomhaat-ecommerce-store`. Open the HTML separately in Chrome. Read `CLAUDE.md`, `decisions.md`, `PLAN.md`, `brand/HandloomHaat-Brand-Guide.md`, the applicable PRDs under `product/`, and the relevant parts of `engineering/Architecture.md`, `engineering/Low-Level-Design.md` and `engineering/Coding-Practices.md`. Check the current working tree before editing.

**Decision status**

- **Approved** covers the header, hero and discovery choices in sections 1–3. The later header revision replaces the earlier two-row design.
- **Design defaults** cover sections 4–11 where the owner delegated judgement. The HTML shows the chosen treatment. Individual defaults were not separately approved. Existing PRD requirements and agreed brand rules still apply.
- **Demo** means the HTML illustrates an interaction using sample data or a local rule. It does not prove a production integration exists.
- **Gap** means a requirement is absent or approximate in the HTML. Carry it into the relevant work item or report the dependency.

### Resolve differences before coding

| Difference | Implementation decision |
|---|---|
| Brand guide specifies a single campaign, one action and no automatic motion | The subsequent homepage approval explicitly chooses three campaigns, timed rotation, two actions and a product link. Record this scoped exception in the decision log and reconcile the homepage portion of the guide when editing those documents is in scope. Preserve the original as the fallback. Keep other carousels manual. |
| Prototype allows guest saves and bag changes | Follow PRD-01. Guests can browse and text-search. For wishlist, bag, image search and interactive stylist, prompt for sign-in, preserve context and resume the intended action once. Enforce access on the server. |
| Prototype uses a demo account, local storage and a simulated order | Use application authentication, real catalogue and database-backed customer state. Payment and delivery remain simulated per the assignment. A working order must persist through the real checkout flow. |
| Prototype has generic “Shop this look” on every campaign | Link only when the depicted piece is identifiable and shoppable. Use the maker or weave destination for a process-only image. |
| Prototype uses system fonts, a wider canvas and compact controls | Use the approved fonts, 1440px content limit, shared tokens, corners, spacing and accessible targets in the app. |
| Prototype regional view is a schematic | It is a selection and layout reference only. A verified state-boundary map with weaving clusters remains outstanding. |
| Current catalogue flags disable try-on and custom colours | Preserve eligibility. Show actual colour matches. Never enable unavailable options to match a mockup. |

## Page sequence

| Order | Desktop block | What it helps the visitor do |
|---|---|---|
| 1 | Sticky header | Navigate, search, get styling help or return to the bag |
| 2 | Campaign hero | Enter through a product, a collection or a maker story |
| 3 | Explore by weave / fabric | Compare textile close-ups immediately below the hero |
| 4 | In the shop | Browse new arrivals, editor’s picks and recent products |
| 5 | Shop by category | Find a specific kind of garment |
| 6 | Personal styling | Get a shortlist without losing shopping context |
| 7 | Dress for the occasion | Explore six curated edits in one panel |
| 8 | India, through its weaves | Connect a state with its textiles and makers |
| 9 | Discover your colour | Preview matching pieces and open filtered results |
| 10 | Behind the loom | Meet a maker and inspect provenance |
| 11 | Footer | Reach help, discovery, shopping and subscription links |

Keep the floating stylist available throughout. The numbered design sections below group related behaviours, so use this table for actual page order.

## 1. Header and navigation — approved

Use one compact row with the horizontal Heritage Monogram at left, centred navigation and utility controls at right. No announcement strip or permanent search field. Reduce vertical padding on scroll while keeping controls and focus visible. Give the logo link one accessible name, “HandloomHaat home”.

- Navigation order is New Arrivals, Sarees, Ethnic Wear, Weaves, Regions, Collections, Our Weavers. Add Offers only for a valid active campaign. Place Occasions under Collections and Our Story under Our Weavers. Keep order tracking and rewards inside the account.
- Use image-led multi-column menus. Group Sarees by weave, fabric and occasion. Keep results within the parent category. Use the full relevant directory for long lists. Support pointer, click, Enter, Escape and keyboard travel between trigger and panel. Close on outside interaction and return focus on Escape.
- Right-side actions are Ask a stylist, Search, Account, Wishlist and Bag. Show accurate saved counts and total bag units. Both stylist buttons open the same conversation.
- Search opens an overlay with text suggestions, relevant products, thumbnails, INR prices, makers, weaves and image upload. Include recent searches where permitted, real popular queries when available and useful alternatives for zero results. Ignore stale responses. The demo uses word matching and average image colour. Production visual matching and natural-language intent need their own service integration.
- Bag opens a **dedicated page** so long orders can be reviewed comfortably. Keep quantities, remove, move to wishlist, line prices and totals accessible. No bag drawer. Preserve the previous page and selection on return.
- At narrow desktop widths, test menu fit with Offers and counts present. Shorten gaps or group lower-priority entries into an accessible overflow menu before labels collide.

## 2. Personalised campaign hero — approved

### Composition and content

Use a stable 40% copy / 60% photograph split across all slides, 500–550px tall on desktop. Place restrained woven texture over Parchment. Keep copy as HTML. Use a Madder label, large Peacock serif heading, Tobacco description, solid primary button and secondary underlined action. Position “Shop this look” in the image’s lower right where applicable. Preserve the face, garment and border at all tested widths with per-image focal points.

| Fallback element | Exact content or action |
|---|---|
| Label | THE HANDLOOM EDIT |
| Heading | Woven by hand, rooted in place. |
| Body | Discover Indian textiles by weave, region and maker. |
| Primary | Shop by weave → scroll to the weave panel below the sticky header |
| Secondary | Shop new arrivals → activate New arrivals and scroll to the product grid |
| Image | Approved red/maroon and gold saree photograph with visible textile detail |

Use three different stories. **Inspire** shows a relevant fashion piece. **Discover** opens a complementary collection, occasion or weave. **Connect** introduces a maker or craft. Link the text and photography to the same verified records. Where an approved maker portrait is missing, use a clearly described textile study pending artwork.

### Campaign selection and freshness

1. Maintain at least 20 approved, hero-ready images. Suggested mix is 4 premium sarees, 3 contemporary outfits, 3 craft stories, 3 regional stories, 3 celebrations, 2 everyday cottons and 2 textile details. Reusing a catalogue crop in the demo does not establish approval for a full-width campaign.
2. Associate each image with descriptive alt text, focal point, applicable products, maker, weave, state, theme, occasion, dates, audience, approved copy variants and validated destinations. Use existing marketing models before proposing schema changes.
3. Generate copy variants ahead of time using verified facts. Marketing approves themes and variations. Serve approved combinations from cache without waiting for a model on first paint. Do not invent maker quotes, urgency, discounts or authenticity claims.
4. Exclude expired, unpublished and unavailable campaigns. Apply eligible marketing pins to individual slots. Rank remaining options using permitted interests and current context. For a first visit use a balanced edit. Respect the PRD’s deferred preferences and saved-chat scope.
5. Choose distinct stories, avoid the previous opening photograph where possible and keep the set stable on reload and Back. Refresh at a new session or after a significant preference change on a subsequent home visit. Never replace a slide during interaction. Recheck availability. If only one valid campaign remains, hide unused controls. If selection fails, serve the approved fallback with valid destinations.
6. The HTML samples catalogue records and local history. AI copy generation, marketing scheduling, pinning, consent-aware ranking and session refresh after meaningful activity remain integration work.

### Motion and interaction

- Default cinematic treatment uses an 800ms crossfade, a subtle 100–104% image zoom, then staggered label, headline, body and action reveals during the first 1.4 seconds. Keep text readable over a stable background. The footer animation switch is a prototype comparison tool. Keep a subtle fade alternative for review.
- Display each slide for 8 seconds. Show previous/next buttons, three selectable progress lines and a labelled pause/play control. Stop after one cycle on slide three. Manual selection stops autoplay until Play.
- Pause while hovered, keyboard-focused, offscreen, covered by a dialog or in a hidden tab. Never resume an explicit pause on blur. With reduced motion, disable autoplay and zoom and allow manual changes.
- Use one active heading and one focusable slide at a time. Exclude outgoing slides from accessibility and tab order. Preserve keyboard focus when updating controls. Avoid repeated live announcements during autoplay.

## 3. Product discovery — approved

Keep familiar positions and personalise items within them. Interleave discovery with shopping and stories to avoid a long series of similar grids. Price remains a listing filter. Season belongs in campaigns, artisan discovery in storytelling and collections in merchandising.

| Block | Presentation and behaviour |
|---|---|
| Weave | Start with four close-ups for Kanjeevaram, Banarasi, Chanderi and Pochampally Ikat. Show state and weave. Hover or focus reveals a short verified detail, Shop now and Discover the craft. The main action opens filtered results. View all weaves opens the complete directory. |
| Fabric | Use the adjacent tab in the same footprint. Source fabric values from the catalogue, including Silk, Cotton, Silk Cotton and Wool where available. Change the heading, selection state and directory link together. |
| Category | Use one larger editorial tile with complementary portrait tiles, plus All categories. Show only categories with products. Preserve the hierarchy and support more than four categories. |
| Occasion | One large lifestyle image and a changing feature panel. Offer Wedding, Festive, Workwear, Everyday, Celebrations and Ceremonies where available. Change image, description, matching items and action together. Workwear, Celebrations and Ceremonies are hand-picked demo groupings. Confirm merchandising membership before publication. |
| Region | Pair the India map with a state dropdown and right-side detail panel. Show all states, distinguish those with stock and label weaving clusters. Selecting a state or cluster updates both controls, image, introduction, weave links, products and makers. Use verified, appropriately licensed geometry and place data. Provide an equivalent accessible list. Until verified artwork exists, use the selector and regional directory. |
| Colour | Use labelled photographic swatches, a selected state, live product preview and All colours. Link to the full matching set. Offer customisation separately only when the item and feature permit it. Use catalogue colour names. |

For a discovery link, encode stable catalogue identifiers using the listing’s existing URL contract. Make Back restore the selected tab, filters and scroll position. Retain empty-state guidance when an item is removed after initial render.

## 4. Product showcases

“In the shop” defaults to New arrivals. Use four portrait cards at 1280px and above, adapting to the shared grid at smaller desktop widths. Editor’s picks uses curated records. Recently viewed appears only with permitted history. Remove duplicates, unavailable records and empty tabs. Shop all opens the catalogue. The prototype uses fixed sample IDs. In production use publication order and approved collection membership, with deterministic tie-breaking. Do not imply bestseller status without sales evidence.

## 5. Product cards, quick view and bag

- Use consistent 4:5 images, a stable image area and an alternative angle on hover. Keep the name, origin, maker and INR price visible. Include a labelled wishlist toggle with a pressed state and an accessible Quick view action. Do not rely on hover alone.
- Quick view presents the gallery, price, colour, available sizes, catalogue description, fabric and care, craft passport and purchasing controls. Link to the full product journey for complete specifications, blouse stitching, measurements and other required choices. Changing a variant must update availability and price.
- A garment with sizes cannot be added without choosing one. Preserve selection across sign-in. Validate the variant, stock and price on the server. Distinguish customised lines when merging quantities. Announce success and restore the previous state on failure.
- The demo’s six-photo gallery, client-side subtotal and demo order are interaction examples. Use original asset records and the application’s money conventions. A price in whole rupees in a CSV must not silently become a price in paise. Use the existing currency formatter.
- In the dedicated bag, verify quantity changes, remove, move to wishlist, continue shopping, empty state and return from checkout. Recheck totals before checkout. Never clear a bag on a failed order.

## 6. AI and personal styling

Use the dark Peacock split panel, header action and floating sparkle button as entry points to the same stylist. The demo collects occasion, fabric and budget and filters catalogue items locally. The intended experience is conversational. Preserve shopping progress when opening, exploring a recommendation and returning. Ask for missing variant or measurement choices before purchase.

Follow PRD-01 for guest prompts, quota enforcement and provider disclosures. Signed-in support chat, stylist messages and image searches share 20 interactions per day. Show remaining allowance and reset time when blocked. Preserve ordinary search and browsing when the provider is unavailable. Keep AI calls behind the application’s server boundary.

Virtual try-on requires an eligible product, sign-in, adult eligibility, explicit consent and user upload. Limit to five previews daily. Apply the PRD retention disclosure and do not persist try-on photos or previews. Label generated illustrations beside the image, retain access to the original and avoid promises of exact fit or colour. These are dependencies for the relevant feature work, not a request to implement a separate AI platform within the homepage task.

## 7. Behind the loom and craft passports

Use the approved left photograph and right Sage panel, with maker name, town, state, short story, Meet our weavers and Explore by region. The demo uses a weaving study with the Odisha maker record. Do not describe a textile photograph as a portrait. Prefer supplied maker artwork when available. Keep imagery and biography tied to the same maker.

The craft passport in quick view should link to product provenance, technique, materials, production process, care and available authenticity evidence. Avoid fabricated certificates. The maker directory must expose all relevant pieces, including when a maker has more than one weave.

## 8. Editorial content

The campaign, category grid, occasion-specific edits and maker panel provide editorial variety. Use product detail and occasion to explain why an item is relevant. Keep campaign and merchandising copy editable through existing content controls. A separate journal, reels feed, lookbook and tutorial library were options discussed earlier. They are outside this prototype.

## 9. Trust and social proof

Prioritise visible origin, maker, care and the craft passport. Identify generated illustrations and fictional demo records. Display a certification, verified review, shipping benefit or impact number only when substantiated. The reference intentionally has no invented ratings, testimonials, trust strip or press logos. Place accurate policies in Help once the applicable destinations work.

## 10. Retention and account

Recent products, wishlist and session continuity support return visits. Keep activity isolated by customer and clear personal views on sign-out. Avoid storing customer records in shared browser state. The demo sign-in is a toggle and the newsletter form sends nothing. Connect subscription only to an implemented consent and subscription flow, with validation, pending, duplicate, failure and success states. Otherwise hide it. Loyalty, referral popups and proactive promotions are separate journeys.

## 11. Footer

Use Peacock with the stacked ivory mark. Group Shop, Discover, Help and Stay in touch. The HTML folds Help under Discover. Give Help its own group where space permits. Include working links for catalogue, weave, region, makers, account, support, order tracking and policies as they become available. Back to top should move focus to a useful starting point. Omit empty link targets and developer-only animation controls from the released storefront.

## Visual implementation

| Token | Approved value | Use |
|---|---|---|
| Peacock | #093C3D | Headings, links, primary controls, footer |
| Tobacco | #452517 | Descriptions, product names, prices |
| Parchment | #E4CFAE | Campaign copy surface |
| Warm Ivory | #FCF8EF | Canvas, header, reverse text |
| Antique Gold | #B28A45 | Decorative hairlines only |
| Madder Red | #822F26 | Editorial labels and emphasis |
| Soft Sage | #E3EBE3 | Maker and craft panels |
| Warm Taupe | #62574D | Secondary text and field borders |

These values are for verification. Define colours only in `src/app/globals.css`. Use existing Tailwind tokens and shared components. Source Serif 4 at 600 handles editorial headings. Inter at 400, 500 and 600 handles body and controls. Use the shared type classes, a 4px spacing scale, 24px desktop grid gaps, 32px desktop edges, 48–96px section spacing, 6px control corners and 12px panel corners. Keep body copy within 65 characters per line.

Use `public/brand/handloomhaat-horizontal.png` and `public/brand/handloomhaat-stacked-ivory.png` through the existing Logo component. Preserve aspect ratios, transparent edges and accessible names. The prototype contains 27 distinct product designs, with multiple SKUs for sized pieces. Never hardcode these counts or index into arrays by product position.

## Build in the existing application

### Environment and initial inspection

Use Node.js 22.12 or later per README. From PowerShell in the repository run the applicable commands below. Skip installation when the existing environment is ready. Use the configured development database. Review pending migrations and run the migration command only for intended development setup. Do not reset the database or reimport the catalogue on each run.

```powershell
Set-Location 'D:\Masai\GIT Repository\handloomhaat-ecommerce-store'
git status --short
npm install
npm run db:check
# Only if the development database needs pending migrations
npm run db:migrate
npm run dev
```

Read the existing README and ignored environment setup instructions if configuration is missing. Keep secrets out of code, docs, logs and prompts. Before any catalogue import, inspect `data/catalog/README.md`, `scripts/import-catalog.ts` and the current database. Use `npm run import:catalog` only when needed with the documented arguments. CSVs and image files under `data/catalog/` are import inputs. Query the application database for the storefront.

### Component boundaries

| Existing location | Work |
|---|---|
| `src/app/layout.tsx` | Already owns SkipLink, SiteHeader, main, SiteFooter and fonts. Extend the shared shell once. Avoid duplicate headers and nested main landmarks. |
| `src/app/page.tsx` | Currently contains the hero copy scaffold. Compose the homepage in the specified order, keeping server rendering as the default. |
| `src/components/ui/` | Reuse Button, Container, Field, Logo and SkipLink. Check existing variants before extending them. |
| `src/modules/catalog/` | Inspect current import logic and schema. Add read queries in the appropriate module following the low-level design. Keep import code separate from storefront reads. |
| `src/app/globals.css` | Reuse palette, type and layout tokens. Add only required shared styles and motion preferences. |
| `tests/unit/`, `tests/integration/`, `tests/` | Follow existing test conventions and Playwright configuration. Retain brand regression checks. |

Suggested component names are CampaignHero, TextileExplorer, ProductRail, ProductCard, QuickView, CategoryGrid, StylistFeature, OccasionEdit, RegionExplorer, ColourExplorer and MakerStory. These are proposed boundaries, not assertions that files already exist. Use the repository’s current naming and module conventions.

### Data and rendering

- Read public catalogue and active merchandising data server-side. Fetch independent reads concurrently and batch related maker and image data. Pass small serialisable view models to client components. Keep interactions such as tabs, timers, dialogs and the selector local to their owning components.
- A product summary needs stable product and variant identifiers, name, canonical destination, display price, availability, origin, maker, weave, fabric, colour and ordered image references with alt text. Fetch gallery and purchase details on demand. Check actual schema names and map once in the module.
- Keep user-specific counts, recent history and recommendations separate from shared public caches. Validate every customer mutation on the server. Reuse application actions and services. Avoid new schema tables or dependencies without first checking existing facilities and documenting the reason.
- Prioritise only the first visible campaign image. Reserve image dimensions and use responsive image sizes. Defer the other campaigns and below-fold media. Avoid shipping the reference HTML’s embedded asset payload to production.
- Return a fixed fallback hero on selection failure. If a section has no eligible data, hide it or offer a useful alternative. Keep failures local. Loading placeholders should preserve final dimensions. Surface errors with a retry, preserve selections and never show success for an unsuccessful write.

### Recommended work items

The project’s `CLAUDE.md` requires one item per instruction. Use this sequence to choose the next item, keeping the owner’s existing project priorities. Before each item state acceptance criteria, affected files, dependencies and tests. Finish the item and report evidence before proceeding to another.

1. Confirm catalogue readiness, header/footer ownership, design tokens and existing routes. Implement the shared desktop header and accessible navigation using available destinations.
2. Implement the approved static fallback hero, then the three-story campaign player and motion controls with deterministic test fixtures.
3. Wire catalogue-backed weave/fabric tabs and filtered destinations. Add product cards, new arrivals and quick view using the shared product contracts.
4. Add categories, occasion edits, region selection, colour preview and maker stories. Track accurate map geometry and missing approved imagery as dependencies.
5. Integrate account-aware wishlist, dedicated bag and search as their application modules become available. Verify return paths and variants.
6. Connect marketing selection and stylist features in the planned order. Preserve useful non-AI fallbacks.
7. Complete footer destinations, accessibility, performance and end-to-end checks. Compare screenshots with the reference, allowing for approved implementation differences.

## Acceptance and verification

| Check | Expected result |
|---|---|
| Desktop layout | Check 1024, 1280, 1440 and 1920px. No clipped navigation, headings, faces, controls or horizontal scrolling. Test 200% text zoom and existing reflow checks. |
| Hero | Use a controlled clock. Verify 8-second advances, end after slide three, manual stop, pause/resume, reduced motion, tab hiding, focus, hover, Back and expired campaign fallback. |
| Navigation | Keyboard reaches every menu, search and account control. Escape closes the active layer and restores focus. Campaign actions land on the intended tab or product. |
| Discovery | Check every tab, state, colour and category. Results match selected filters, map and dropdown agree, unavailable selections have clear alternatives, Back restores context. |
| Product | Open a saree and a sized kurta. Check gallery, maker, price, care and required size. Reject stale variants, prevent duplicate submissions and confirm variant-specific pricing. |
| Authentication | Guests can browse and search by text. Protected actions prompt for login and return to the same context. Switching accounts must never expose previous shopper data. |
| Shopping | Add multiple items, change quantities, remove, move to wishlist and test an empty and a long bag. Verify totals after refresh and preserve contents on checkout failure. |
| AI | Test signed-out, eligible, disabled, quota exhausted and provider failure. Standard search and product browsing continue working. |
| Accessibility | Target WCAG 2.2 AA. Use visible focus, semantic headings, labelled swatches, accessible tabs and dialogs, 4.5:1 body text contrast, 3:1 large text and essential controls, and live bag feedback. |
| Resilience | Test missing photos, no inventory, empty collections, slow queries and broken campaign references. No dead controls or fabricated fallback claims. |

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
# Once when the Playwright browser is missing
npx playwright install chromium
npm run test:e2e
npm run build
git diff --check
git diff --stat
```

Use the configured development/test database and follow the repository’s test isolation instructions. Run the relevant tests per item and the complete suite for the assembled page. Record commands, actual results, skipped checks and reasons. These commands describe verification for Claude Code. This guide does not claim that the production app passed them.

## Paste into Claude Code

> Read CLAUDE.md, decisions.md, the homepage build guide and its companion HandloomHaat.html. Inspect the current branch, shared shell, catalogue and relevant PRDs. Treat the later approved desktop hero and header choices as scoped design updates. Identify conflicts and missing assets explicitly. Follow the project’s one-item workflow. Start with the mandatory content inventory and role mapping. Then apply the agreed database and live-update contract to the first authorised item. Before editing, state the acceptance criteria, affected files and tests. Reuse the existing UI components, tokens and application data. Keep protected actions consistent with PRD-01. Verify the item, review the diff, explain server and database changes in plain language, record outstanding integrations and stop for review. Do not stage, commit or push. Remind me to export the session with /export.

When asking for a later item, replace the sentence specifying the first authorised item with the desired work item. Keep owner decisions separate from implementation suggestions in project records.



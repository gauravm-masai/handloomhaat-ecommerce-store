# HandloomHaat | Evaluation 1 build plan

14 December 2026 · Pre-implementation · All work pending. Times assume IST.
Submit Friday 18 December by 8 PM. Target 6 PM. Demo Saturday 19 December between 2 and 4 PM, exact slot pending.

Build an original custom storefront with Claude Code from an empty folder. Make weave, origin and maker central to discovery. Use a real database with simulated payments and delivery. Use fictional demo details and never collect real payment credentials.

## Monday 14 Dec | Define before coding

1. Place PLAN.md first in the empty project folder. Verify Git, Node.js LTS, npm, VS Code and Claude Code versions and sign-in on Windows. Set up GitHub, hosting and separate development and production databases. Initialize Git, ignore secrets and generated files, add .env.example with names only. Commit this plan before the first Claude Code prompt.
2. Write CLAUDE.md using the working agreement below. Prepare logs/ and docs/. Save every Claude Code session with /export outside Git, redact passwords, keys and personal data, then add dated exports to logs/. Preserve failed prompts and corrections. Record your decisions separately from AI suggestions.
3. Write three PRDs in docs/. Discovery covers accounts, search, filters and product details. Purchase covers stitching, cart, checkout, history and tracking. Admin covers weavers, product management and fulfilment. Include persona, goal, screen flow, rules, errors, exclusions and acceptance criteria. Map each requirement to a component, test and demo step. Proposed rule for review: ₹799 per stitched saree, one measurement set per configured line.
4. Write docs/nfr.md. Proposed targets include no overflow at 360, 768 and 1440 px, keyboard checkout, labelled errors, visible focus, 4.5:1 normal text contrast and mobile Lighthouse scores of 85+ performance and 95+ accessibility on catalog and product pages. Record conditions and scores. Require cart persistence, one order per checkout attempt, private user data and zero committed secrets.
5. Draw docs/architecture.md. Proposed stack is Next.js, strict TypeScript, Tailwind CSS, PostgreSQL, Prisma, an authentication library and Vercel. Build the store and admin flows from scratch. Browser → server → database. Server owns authorization, stock and pricing and calls local payment and delivery simulators. Document tradeoffs and verify hosting with a preview deployment.
6. Write docs/design.md with schema, keys, indexes, routes, sample inputs and outputs, validation, errors and checkout sequence. Users own cart items and orders. Weavers have products. Cart items link products to optional measurements. Orders own item snapshots of price, product and measurements. Store money in paise. Separate payment and shipping states. On simulated success recheck stock, save order and items, update stock and clear cart in one transaction. Use a unique checkout attempt ID to prevent duplicates. Failure retains the cart.
7. Write docs/brand.md with audience, promise, original wordmark, logo spacing, voice, example copy, photography and credits. Explore ivory, indigo and madder with textile close-ups and maker credits. Avoid unsupported claims about weavers.
8. Write docs/styleguide.md with colour tokens, typography, spacing, breakpoints, image ratios, navigation, forms, buttons, cards and status indicators. Specify loading, empty, focus, disabled, success and error states. Sketch mobile and desktop home, listing, product, checkout and admin. Review a product card and stitching form before scaling the design.

## Working agreement for CLAUDE.md

One numbered component per prompt. Read its PRD and design first. State acceptance criteria, affected files and tests. Keep changes focused, components small and validation shared. Use migrations and repeatable seeds. Keep database access server-side. Explain new dependencies. Avoid unrelated rewrites and destructive resets. Keep secrets out of prompts and logs.

For each component run lint, type checks, relevant tests and production build. Check normal and failure paths on mobile and desktop where applicable. Review the diff, explain the server action and database change in plain language, record evidence and commit before starting the next component. Export every session.

## Tuesday 15 Dec | Foundation and discovery

- [ ] 01 Scaffold the app, checks, database connection and preview deployment.
- [ ] 02 Migrate and seed at least 25 products across 6 or more weaves. Validate name, weave, state, fabric, weaver, price and image on every item. Include Kanjeevaram silk and contrasting examples.
- [ ] 03 Build shared controls, header, footer and home. Check navigation and image loading.
- [ ] 04 Build signup, login, logout and roles. Allow public browsing. Require login for cart, checkout and history. Restrict admin pages and actions to admins.
- [ ] 05 Build database listing with maker, weave, origin and fabric. Verify data changes appear.
- [ ] 06 Add search and combined weave, state, fabric and price filters. Check reset and no results.
- [ ] 07 Build product details and verify unavailable and sold-out states.

## Wednesday 16 Dec | Complete a purchase

- [ ] 08 Add stitching form with units, required fields and ranges. Toggle off to remove ₹799.
- [ ] 09 Build database cart with edit, quantity and remove. Preserve different measurement sets as separate lines.
- [ ] 10 Build address, simulated delivery estimate and final review. Block invalid addresses, empty carts and unavailable stock.
- [ ] 11 Implement simulated payment success, failure and retry. Test duplicate submission and transaction rollback.
- [ ] 12 Build confirmation, order history, details and tracking. Verify ownership. Deploy and repeat the purchase.

## Thursday 17 Dec | Admin and live checks

- [ ] 13 Add weaver creation and product add/edit. Verify storefront publication and price updates.
- [ ] 14 Add admin order list and detail. Advance placed → packed → shipped → delivered and verify shopper tracking updates.
- [ ] 15 Apply production migrations, seed once, prepare private shopper and admin logins and verify public site in incognito.
- [ ] 16 Only after core checks pass, add one extra at a time. Prioritize weaver pages, wishlist, then 50-word AI weave stories. Location autofill and review summaries are optional if time permits. Retest after each extra. Drop extras first if behind.

## Friday 18 Dec | Freeze, test and submit

Morning: freeze features. Unit-test pricing and measurements, integration-test persistence and checkout, run live browser journeys and measure NFRs. Record actual Pass or Fail for these ten README checks with evidence.

1. Signup, login, logout and logged-out redirects work.
2. Catalog meets seed counts, field and image requirements.
3. Four filters combine correctly, including Kanjeevaram silk and empty results.
4. Missing measurements block stitching and valid stitching adds ₹799 per unit.
5. Cart edits persist across login and distinct measurement sets stay separate.
6. Invalid address and empty cart block checkout.
7. Failed payment preserves cart and retry creates exactly one order.
8. Order retains measurements and original totals after product edits.
9. Shopper cannot read another order or use admin pages and actions.
10. Admin adds a weaver, publishes and edits a product and updates delivery visibly.

Afternoon: finish README.md with live URL, stack, database, setup, migrations, seeds, mock behaviour, extras and test results. Update diagrams and prepare a table-by-table explanation. Verify PLAN.md, CLAUDE.md and sanitized logs/. Check tracked files and history for secrets. Verify public GitHub and live URLs in a signed-out private window without a site passcode. Rehearse, submit both links by 6 PM and confirm receipt. Hard cutoff 8 PM. Repeat live walkthrough that night.

## Saturday 19 Dec | Six-minute demo and six-minute Q&A

Prepare private browser window, both logins, database with demo data, GitHub, hosting dashboard and Zoom screen sharing. Close distractions, enlarge text and join early. Rehearse twice with a timer before the slot.

| Time | Show and explain |
| --- | --- |
| 0:00–0:45 | Lead with maker and weave discovery. Filter to Kanjeevaram silk. |
| 0:45–1:45 | Show measurements, validation and ₹799 cart change. |
| 1:45–2:55 | Show saved cart, simulated purchase, history and matching database row. |
| 2:55–4:10 | Publish a product, verify storefront, update delivery and show shopper status. |
| 4:10–5:30 | Show plan, Claude rules, successful and corrected prompts, one design decision and one negative test. |
| 5:30–6:00 | Navigation buffer and recap. Stop by six minutes. |

Practise explaining every table, how a click reaches the database, duplicate prevention, permissions, secret storage, simulations, AI mistakes and verification. If something fails, explain expected behaviour and move on.


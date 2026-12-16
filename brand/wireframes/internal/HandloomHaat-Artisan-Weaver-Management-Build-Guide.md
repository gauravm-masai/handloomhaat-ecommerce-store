# HandloomHaat | Artisan & Weaver Management

Implementation guide for HandloomHaat-Artisan-Weaver-Management.html · Desktop · PRD-04 J01–J06

## Paste into Claude Code

> Implement PRD-04 in the existing HandloomHaat repository. Read CLAUDE.md, product/PRD-04-Artisan-and-Weaver-Management.md, this guide and the companion HTML in brand/wireframes/internal/. Explore both wireframe views. Check current code and migrations before proposing changes. Begin with Component 1. State the acceptance criteria, affected files, database impact and tests before coding. Use shared staff authentication, catalog, media and fulfilment services. Preserve existing data. Verify each component, explain the result and follow the repository approval checkpoint before starting the next. Do not stage, commit or push.

## Sources and prototype boundaries

Follow decisions.md, the engineering architecture, low-level design and coding practices, and brand/HandloomHaat-Brand-Guide.md. Consult PRD-02 for access, PRD-03 for catalog attribution, PRD-01 for public pages and orders, PRD-06 for support and fulfilment and PRD-09 for AI restrictions.

Open the HTML locally. Use Switch to artisan to see Kavitha Elango’s experience and Switch to manager to return. The role switch is solely for reviewing the wireframe. Never ship role impersonation, embedded data, mock identities, placeholder earnings or hardcoded statuses. The prototype uses 25 Batch 1 makers, 57 products and eight fictional jobs. One draft is deliberately unlinked for testing. Reload resets changes. The real application must read and persist authorized data and update live views.

Keep the shared desktop staff layout. Use the approved logo, sage navigation, warm ivory background, madder red primary actions, peacock headings, taupe metadata and decorative gold rules. Reuse global tokens, Source Serif 4 and Inter, 6 px controls and 12 px panels. Use semantic tables, accessible names, text status labels, visible focus, keyboard dialogs, focus restoration and upload feedback. Inspect at 1280 and 1440 px and increased zoom. Provide loading, no matches, validation, retry, expired session, stale edit and permission-denied states.

## 1. Navigation, maker directory and onboarding | J01

Reuse src/app/staff, src/components/staff, src/modules/staff-auth and src/modules/access. Follow the current staff landing policy. Check staff home, successful sign-in and existing-session redirects. Keep the administrator workspace independent. Suggested routes are /staff/artisans, /staff/artisans/products, /staff/artisans/jobs and /staff/maker/profile, /staff/maker/work, /staff/maker/earnings. Follow existing conventions where present.

| Capability | Scope |
| --- | --- |
| artisan.profile.manage | Manager can create and maintain all maker profiles and portfolios |
| artisan.product.link | Manager can assign and correct product attribution |
| production.update | Manager can respond and mark work ready for any assigned maker |
| artisan.own.edit | Artisan edits only the profile and portfolio linked to the signed-in StaffUser |
| production.assigned.update | Artisan can access and update only assigned jobs |
| Own illustrative earnings | Verify an explicit owner-scoped read policy. The inspected artisan permission list lacks a separate earnings grant. Add the minimum necessary policy and tests if missing. |

Validate active staff identity and permissions at the server boundary for each page, query, action and media read. Scope artisan operations to the authenticated StaffUser.weaverId. Never accept a client-provided maker ID as proof of ownership. A missing link must deny owner-only access. Never preload all staff records into an artisan browser. Restrict a manager to the assigned operational capabilities. Do not expose earnings through the manager profile, public payloads or product links.

Build search by name, code, state, town and craft with state filter, clear, stable paging and linked product counts. Create Weaver with name, location, state, specialities and story. Generate unique persistent code and slug using project conventions. No email, password, invitation or login is required. Treat identical names as possible different people.

Display login state as read-only. In the authorized Access Administration workflow, link the optional StaffUser to the existing Weaver using its unique relationship. Validate eligible identity and reject a conflicting link. Preserve the maker ID, products, jobs and earnings. Deactivation ends login access only. Never create another profile as part of login setup.

**Verify** creation without credentials, search after reload, safe optional login linking, and continued manager access after deactivation.

## 2. Shared profile, portfolio and public preview | J02

Share one editor and one source of truth. Use Weaver.version for optimistic concurrency. On a stale update preserve unsaved text, present a clear conflict and reload current values before retry. Record the real editor, time, affected maker and changed fields in the project audit mechanism, including manager actions on behalf of a maker. Protect private data in logs. No approval queue.

Use PortfolioItem and the existing media pipeline for multi-image upload, validation, captions, alternative text, order and removal. Preserve existing feature-placement behavior when changing the first portfolio image. Use approved fallbacks when no image exists. Preserve shared assets on failure or removal.

Update the public profile, linked product surfaces and featured stories immediately. Reuse existing public weaver routes and storefront visibility rules. Show only public name, region, story, techniques, portfolio and published products visible to that viewer. Exclude contact details, account status, jobs, measurements and earnings. Check both featured-story and product entry points.

**Verify** artisan and manager edits on the same record, conflict handling, guest preview and denied cross-maker reads and writes.

## 3. Product links and passport | J03

Search by product code, product name and maker. Filter linked and unlinked products and publication status. Show current attribution, product image, weave and origin. Let the manager select an existing maker and review a correction before committing Product.weaverId. Revalidate both records and guard against stale reassignment. Catalog staff can inspect the link. Publication remains under PRD-03.

Refresh listing, detail, previous and new maker pages and current craft passport together. Render maker, origin, technique, materials, dimensions, production process and care from linked records. Omit absent optional details. Preserve original order-item attribution, existing assignments and purchased passport snapshots through corrections and withdrawal.

**Verify** linking an unassigned draft, correcting a live link, opening the public passport signed out and reading an earlier purchase after withdrawal.

## 4. Custom production queue | J04

Inspect order confirmation and existing ProductionJob creation. Create exactly one job per customised order item using the unique orderItemId constraint and a transaction safe on retries. Use the order item’s linked maker for custom shades, blouse stitching or both. Keep separate configurations separate. Preserve quantity and promised date. Ready-only lines never create jobs. Capacity is unlimited.

Show item, job reference, order reference, quantity, required shade, stitching design, neckline, sleeves, lining, relevant measurements in inches, special instructions and promised delivery date. Limit details to the work required. No unrelated customer identity, address or other maker’s line data. Derive overdue from an unfinished job and the promised date using the project’s IST date policy. Keep ASSIGNED and READY as the stored states.

Allow the authorized artisan or manager to record a response to instructions. Persist makerResponse with actor attribution. Routine work needs no acknowledgement or custom-colour approval. Exclude reassignment, cancellation and shipping controls from the job screen.

**Verify** mixed checkout, confirmation retries, multiple configurations of the same SKU, overdue dates, sleeveless measurement handling and optional responses.

## 5. Ready and automatic fulfilment | J05

Confirm the job, quantity and person acting before marking ready. Recheck scope and current state. Reuse markJobReady in src/modules/fulfilment/service.ts. Record readyByKind, readyById and readyAt for the actual user. Make repeat submissions and concurrent clicks idempotent. Show the same customer readiness regardless of editor. Preserve one parcel per order.

| Order condition | Required behavior |
| --- | --- |
| Custom work still pending | Wait until the last customised item is ready |
| All-custom order ready | Trigger automatic packing once |
| Mixed order ready | Start after the configured wait, default 10 minutes after the last ready event. Standard lines remain cancellable during the wait. |
| Standard-only order | Start after the configured wait from confirmation, default 10 minutes |
| AI start failure | Recover eligible waiting orders automatically at 23:59 IST |

Inspect advanceOrder, advanceDueWork, rules.ts and settings.ts in the fulfilment module. Verify the existing scheduler and fallback. Prevent duplicate workers or shipping transitions. Respect the required waiting period. Simulate packed, shipped and delivered one step per minute by default. Custom items cannot be cancelled. Keep timers on the server and refresh the customer tracking page. The HTML demonstrates handoff messages only.

**Verify** with a controlled clock, concurrent readiness, repeated agent runs, failure and fallback, and customer-visible status. Do not expose a manual ship button.

## 6. Artisan-only earnings | J06

Use EarningEntry with owner-scoped queries, unique eventKey, orderItemId, amountPaise, entryDate and paidAt. Reuse existing demo entry rules. If no amounts are defined, use explicitly fictional test fixtures and confirm the business rule before adding an automatic calculation. Do not derive payments from product prices or the example amounts.

Show completed work, total illustrative amount, paid and pending subtotals, job reference and payment history. Calculate totals across the full authorized dataset in integer paise. Show entry and paid dates separately. No payout, banking or mark-paid action for this role. Verify a controlled test entry changing to paid updates the subtotals once without transferring money or changing customer payment state.

## Test and handoff

Run npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build against the appropriate test environment. Include server-level negative authorization tests, privacy checks on responses, upload failures, duplicate operations and storefront regression coverage. Keep test data isolated. Report actual results, screenshots, changed files, database changes, unresolved dependencies and a short end-to-end demo. Review the diff and follow CLAUDE.md before continuing.

For a quick wireframe demo, create a maker without login, filter Product links to Unlinked, assign the draft and open the passport. In Production jobs mark JOB-412 ready and observe the waiting message. Switch to artisan, open JOB-414, record a response and mark it ready. Inspect the mixed-order wait and the updated earnings totals.

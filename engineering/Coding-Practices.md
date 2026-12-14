# HandloomHaat | Coding practices for Claude Code

Version 1.0 · Apply to every component in this repository

## 1. Start with one requested item

Read the root CLAUDE.md, latest relevant owner decisions, confirmed engineering/Architecture.md, applicable product PRD journeys and relevant sections of engineering/Low-Level-Design.md. Follow the owner's latest explicit decision when an older instruction conflicts. Report unresolved conflicts that change behaviour. Keep suggested implementation defaults distinct from confirmed business rules.

Inspect the working tree, existing module interfaces, test setup and lockfile. Preserve unrelated edits, especially uncommitted changes. Before writing code, state the requested behaviour, acceptance criteria, affected files or tables and how you will test them. Work on one item at a time. Do not scaffold later tiers, change the stack, perform unrelated formatting or introduce a dependency without explaining its need and trade-offs.

**The owner makes commits.** Leave changes unstaged. Do not commit, push, reset, discard work, deploy to production or run a production migration unless the owner specifically requests that action.

## 2. Build a complete, small change

1. Define input validation, actor scope, domain result and failure paths. Add the smallest required migration and repeatable fixture.
2. Implement the rule as a domain function. Add persistence and a thin server boundary. Add UI states for loading, empty, error and success.
3. Add tests for the change, run the focused tests, then the project checks in section 9. For a bug, keep a regression test. Test-first development is not required in this build.
4. Inspect the full diff and report remaining uncertainties.
5. Explain one user action from screen to server to rows changed. Record evidence and hand back control.

## 3. TypeScript and module rules

- Use strict TypeScript. Treat external input as unknown until validated. No implicit any, unchecked casts to domain types, blanket lint suppressions or non-null assertions to hide missing data.
- Prefer named functions with explicit inputs. Use meaningful names such as amountPaise, promisedDate, occurredAt and quantity. Use PascalCase for components and types, camelCase for functions and variables, and map database snake_case explicitly in Prisma.
- Use discriminated unions for outcomes. Handle every state exhaustively. Distinguish a recoverable business rejection from an unexpected exception. A failed simulated payment must preserve its history.
- Share Zod contracts between forms and server code where appropriate. Always parse again on the server. Keep server-only dependencies outside client import graphs.
- Export narrow module APIs. Do not import another module’s repository from a page. Pass the transaction client through the coordinator. Do not start independent transactions in nested services.
- Put pricing in pricing/, Gemini calls behind the server gateway and clock access behind a replaceable clock. Prefer direct, readable functions over generic factories or new frameworks. Extract reusable components when behaviour is genuinely shared.
- Comment the reason for an invariant, especially rounding, expiry, locking and retries. Update obsolete comments when behaviour changes.

### Example of the expected boundary

The following illustrates the shape of an action. Adapt imports and names to the implemented module.

~~~ts
"use server"

export async function confirmPayment(input: unknown) {
  const shopper = await requireShopper()
  const parsed = confirmSchema.safeParse(input)
  if (!parsed.success) {
    return { kind: "invalid", fields: parsed.error.flatten().fieldErrors } as const
  }
  const result = await checkout.confirm(shopper, parsed.data)
  if (result.kind === "confirmed") {
    revalidatePath("/cart")
    revalidatePath("/orders")
  }
  return result
}
~~~

The service owns the transaction and verifies attempt ownership. The action never accepts an authoritative customer ID, price or role. Refresh views only after a committed change. A returning browser must be able to recover the order using its original attempt.

## 4. Next.js, React and Tailwind

- Render read-heavy catalog and detail views on the server. Use client components for interactive controls, local previews and browser APIs. Keep client props small and serialisable.
- Keep filters, pagination and sort in validated URL parameters. Preserve them when returning from a detail page. Do not put measurements, messages or private identifiers unrelated to navigation in URLs.
- Derive totals from the returned quote. Never implement a second pricing formula in JSX. Keep cart and order state authoritative on the server. Preserve form entries on errors and prompt for review when the quote changes.
- Prevent duplicate submissions in the interface and enforce idempotency in the service. Avoid effects for derived state. Ignore obsolete responses when a shopper changes filters or colour quickly.
- Cache only data with a defined audience and invalidation trigger. Never share personalised prices, restricted catalog results, invoices or carts across shoppers. Refresh affected lists, product details and related pages after publication.
- Use semantic HTML, labelled inputs, visible focus, keyboard-operable dialogs and actionable inline errors. Announce cart updates. Label swatches with text and identify generated illustrations. Restore focus after dialogs.
- Use shared visual tokens and components from the approved style guide when available. Reserve image dimensions and serve appropriate sizes. Keep essential catalog content available during AI outages.
- Check 360, 768 and 1440 px for overflow. Verify keyboard-only checkout and text contrast. Use the quality targets in CLAUDE.md and record measured values separately from targets.

## 5. Database and financial correctness

| Situation | Required practice |
| --- | --- |
| Schema change | Commit-ready migration, reviewed SQL, explicit defaults and backfill plan. Test empty and populated development databases. Never reset a shared database |
| Query | Select only needed columns, paginate bounded reads, use deterministic ordering and avoid per-row queries. Inspect query plans before adding speculative indexes |
| Environments | Use pooled application connections and separate migration connection. Preview uses development data. Keep production data out of fixtures |
| Money | Integer paise and exact percentage arithmetic. Never use floating point for settlement or format currency before arithmetic |
| Time | Store UTC instants. Convert to Asia/Kolkata for calendar cutoffs, display, daily quotas and membership years. Inject a clock in tests |
| Checkout | Lock current records, verify full quote and cart revision, scope retries and apply all purchase effects once. Do not call external services inside transactions |
| Audit and history | Snapshot orders and invoices. Append events, corrections and ledger entries with unique business references. Do not rewrite previous financial facts |
| Partial cancellation | Allocate per original unit and funding source. Never restore a redeemed lot twice, pay gift value as cash or issue cash beyond the original payment |
| Timer | Verify expected state and due time in the same transaction as each transition and message. Run the same worker from cron and local tests |
| Catalog import | Owner CLI only. Use deterministic codes and SKUs. Validate rows, report rejected records and run the same input twice |

Prefer database constraints for invariants shared by multiple writers. If handwritten SQL is necessary, use parameterised statements, explain why Prisma alone is insufficient and exercise the migration against PostgreSQL. Keep network calls and large image work outside locks. Retry only recognised transient failures with bounded attempts.

## 6. Where the project rules live

Read the rule at its source. Do not restate it in code comments or other documents.

| Topic | Source |
| --- | --- |
| Accounts, roles, sign-in, deactivation, settings | PRD-02 |
| Catalog, stitching, measurements, custom colour, bulk upload | PRD-03 |
| Shopping journeys, previews, try-on, daily limits | PRD-01 |
| Weavers, production and shipping | PRD-04 |
| Offers, tiers, points and coupons | PRD-05 |
| Cancellation, returns and support | PRD-06 |
| Payment, invoices, GST and refunds | PRD-07 |
| Reports | PRD-08 |
| Stack, structure and build order | Architecture.md |

In code, use configured rates and waits. Never hard-code demo shortcuts into production logic.

## 7. AI, files and privacy

- All Gemini requests use the server gateway with store: false. Validate responses and product visibility before rendering. Never execute instructions embedded in customer text or model output. The model cannot calculate settlement, approve refunds or change permissions.
- Reserve daily usage before provider calls and release once on failure. Daily limits and what may be stored are set by PRD-01 and Architecture section 9.
- Keep chat history server-side. Do not include message contents in reports, error logs or test evidence. Require explicit user confirmation for consequential support actions.
- Validate supported file types, byte size and dimensions. Use the configured storage audience. Clean up failed uploads. Keep secrets, real addresses, measurements, reset links, credentials and private images out of the public repository, screenshots and exported logs.
- Use synthetic fixtures and deterministic provider fakes in automated tests. A fake response proves integration behaviour only. Record real model validation separately when performed.

## 8. Errors and diagnostics

Return stable error codes with actionable customer copy. Preserve recoverable state and keep raw stack traces out of responses. For a provider failure show “AI is not available right now” and preserve the shopping journey. Avoid silent catch blocks. Record safe operation name, correlation ID, duration, result and error category. Never log entire payloads or environment values.

When a test fails, reproduce it in isolation, diagnose the cause and rerun affected checks. Do not weaken assertions, skip important cases, replace working dependencies or hide warnings merely to obtain a passing build.

## 9. Verification contract

Use the repository's package manager and existing scripts. At initial setup, provide equivalent scripts for the tasks below. Commands shown are npm examples, not evidence that scripts already exist.

| Check | Suggested command | Pass condition |
| --- | --- | --- |
| Formatting and lint | npm run lint | No unresolved errors or new warnings |
| Strict types | npm run typecheck | TypeScript no-emit check succeeds |
| Unit | npm run test:unit | Vitest runs pricing, validation and state logic without live dependencies |
| Integration | npm run test:integration | Isolated PostgreSQL tests verify rollback, ownership, concurrency and uniqueness |
| Browser | npm run test:e2e | Playwright covers changed user journeys and recovery paths |
| Production build | npm run build | App compiles with intended environment configuration |
| Review | git diff --check, git diff, git status --short | Changed and untracked files inspected, unrelated work preserved |

Run lint, type checks, relevant tests and the build for each implemented component. Add browser checks for changed screens and real PostgreSQL integration tests for persistence. Before release run the complete suite. Use isolated fixtures and controlled clocks. Prefer accessible locators over CSS internals, and wait for observable state instead of arbitrary sleeps.

### Minimum regression cases by change

| Change | Tests to include |
| --- | --- |
| Account or staff | Session separation, expiry, revoked role, wrong owner, retained email |
| Catalog or cart | Repeated import, unpublished or member-only item, missing image, measurement edges, cart reload |
| Pricing or checkout | ₹7,990 and rounding edge cases, stale equal-value quote, failed retry, double submission, zero due |
| Worker or production | Wrong maker, repeated ready mark, concurrent ticks, midnight boundary, cancelled items |
| Finance or loyalty | Partial units, expired lot, duplicate approval, failed refund, negative balance and coupon expiry |
| AI or support | Invalid provider result, shared quota, failure release, missing consent, transcript handoff |
| Analytics | Zero orders, cross-month refunds, duplicate joins, deactivated customer, IST cutoff |

## 10. Handoff format

Use this short report after each component.

~~~markdown
### Component and PRD journey
- Behaviour delivered and acceptance criteria met
- Files changed and why
- Server action, tables changed and transaction boundary
- Commands run, results and evidence
- Checks not run, blockers and remaining decisions
- Demo steps and expected visible result
- Suggested commit message for the owner
~~~

Leave the work for owner review. Remind the owner to use /export at session end, redact sensitive content and retain dated evidence in logs/ including failed prompts and corrections. Do not claim a check passed, a deployment succeeded or a file was committed without evidence.

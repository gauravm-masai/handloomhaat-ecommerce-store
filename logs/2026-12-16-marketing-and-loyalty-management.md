# Session log: marketing and loyalty management

Date: 16 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build marketing and loyalty management from wireframe and instructions"
2. "give logs for this session like for other sessions"

Claude asked one question before building, about scope. The owner answered "All 7 in one go". Part of the session was summarised automatically by the tool when it grew long.

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | Build from the marketing and loyalty wireframe and its build guide (with PRD-05). |
| Scope | All seven parts in one go. |
| Campaigns | Live as soon as created: no drafts, dates, scheduling, pause or resume (build guide section 3). This overrides PRD-05 J02. |

### Claude's suggestions (not decisions)

| Topic | Suggestion | Outcome |
| --- | --- | --- |
| Existing campaigns | Visible ones stay live with no end date; paused, expired or future ones become inactive. | Built this way. |
| Stopped campaigns | A deactivated or deleted campaign keeps its links, so its content and offers never become independent by themselves. | Built this way. |
| Campaign audience | It also limits who may use the campaign's offers. | Built this way. |
| Banner artwork | Chosen from pictures already used for banners. No upload. | Built this way. |
| Featured collections | Shown under the homepage hero, only when there is one. | Built this way. |
| Member-only pieces | Members see them in the product list and search. Homepage sections stay public. | Built this way. |
| Published offers | Can be taken offline but not deleted. | Built this way. |

## What was built

A "Marketing & loyalty" workspace at `/internal/marketing`, with six tabs.

- **Campaigns:** create (live at once), preview, deactivate and delete, for a chosen audience.
- **Storefront content:** draft, preview, publish and withdraw for banners, collections, articles and lookbooks. Featured collections now show on the homepage.
- **Offers and coupons:** create and edit, duplicate codes refused, and a test checkout that uses the cart's own rules.
- **Members and points:** statements, credit and debit with a reason, gift coupons and member-only access.
- **Loyalty rules:** changes need a written summary, and a stale edit is refused.
- **Reports:** totals by date and campaign, from real orders and points.

**Server and database:** every action checks the permission on the server, inside the transaction, and writes an audit entry. Creating a campaign saves the campaign, its links, the outbox messages and the audit entry together. One additive migration, `20261221000000_marketing_workspace`, was applied to the development database: campaigns can have no end date and can be marked deleted, and collections can be member-only. No new dependency.

## Files

New: `src/modules/marketing/`, `src/components/staff/marketing/`, `src/app/internal/marketing/`, `src/modules/storefront/featured.ts`, `src/components/home/FeaturedCollections.tsx`, the migration, `tests/integration/marketing.test.ts` and `tests/e2e/staff-marketing.spec.ts`.

Changed: `prisma/schema.prisma`, offer rules and service, loyalty service, storefront hero and listing, editorial queries, navigation, homepage, staff landing page, `WorkspaceGate.tsx` and `decisions.md`.

## Checks

Results as last run for each.

| Check | Result |
| --- | --- |
| Type check | Passed |
| Lint on `src` and `tests` | One warning that was there before |
| Full `npm run lint` | 14 errors and 1 warning, in scripts under `data/catalog` and the catalogue import, not from this work |
| Unit tests | 344 of 344 passed |
| Marketing database test | 6 of 6 passed |
| Related database tests | 71 of 72 passed. The failure: no filter term for "Ladakh Pashmina" or "Ladakh" |
| Browser tests (marketing, home, staff sign-in, shop) | 66 passed, 8 skipped, including a production build |
| Full database and browser suites | Not run |

## Problems found and fixed

- One very large shell command was rejected for its length. Nothing ran; the files were written one at a time.
- Two type errors in the featured collections code.
- Emails created by the tests were left in the development outbox. A temporary script removed them and was then deleted. Audit entries from tests remain, as the audit log cannot be changed.

## Not done / still open

- Shoppers have no screen to opt in to marketing messages, so campaign emails reach nobody unless the flag is set in the database.
- Points are not reversed on refunds; the Finance refund flow is not built.
- Banner pictures cannot be uploaded and their alt text cannot be edited.
- Reports link an order to a campaign only through its offers.
- Browser tests cover campaigns, navigation and test checkout. The content, offer, member and rule dialogs were not exercised in the browser.
- Keyboard-only use, browser zoom and two shoppers claiming the last use of an offer at once were not tested in this session.
- Another session was building artisan management in the same folder. Some files are shared, so check the diff before staging.

## Demo steps

1. Sign in at `/internal` as the Marketing & Loyalty Manager and open "Marketing & loyalty".
2. Create a campaign and see it live in the store; deactivate it and see it go.
3. In storefront content, save a draft (the store does not change), then publish.
4. In offers, run the test checkout.
5. Adjust a member's points with a reason, then open reports.

## Reminders

- Nothing was committed or staged. The owner makes all commits.
- Suggested commit message: `Add marketing and loyalty management`.
- Run `/export` to save the raw transcript, redacted, to `logs/raw/`.

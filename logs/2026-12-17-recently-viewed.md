# Session log: Recently Viewed

Date: 17 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a `/export`. A redacted transcript, built from the session file, is kept locally in `logs/raw/` (not committed). No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build Recently Viewed from wireframe and instructions"
2. "generate logs for this session"
3. "Add them to decisions.md for now"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | The Recently Viewed wireframe and its instructions. |
| Scope | Build Recently Viewed now. |

Claude read "instructions" as the Recently Viewed build guide next to the wireframe, with PRD-01 J05 story 33.

### Claude's suggestions (not decisions)

Recorded in `decisions.md` as not yet decided.

| Topic | Suggestion |
| --- | --- |
| Visit | Product IDs only, in the tab's session storage. Wiped on sign-in, sign-out, expiry, account switch and password change. |
| Header link | Under "More" and in the phone menu. A sixth header icon overflowed the page. |
| Cards | Same behaviour as the shop: the card opens the product page, "Quick view" opens the dialog. |
| Length | At most 100 products in one visit. |
| Unavailable items | No label: this release has no temporary unavailability. Hidden products are left out. |

## What was built

- Page `/recently-viewed` with category filters, remove, Undo and confirmed clear.
- A strip of the latest four under the shop and search listing.
- Views recorded from the product page, quick view and wishlist pieces.
- Server action `hydrateRecent`: returns today's details for only the products the visitor may see.
- No database migration. 28 rows of page wording added to the development database.

## Corrections and failed attempts

- One large command to write all the files was too long for Windows. Nothing ran; the files were written one at a time.
- A clock icon in the header made the page 41px too wide at 1440px, breaking the new and the wishlist overflow tests. The link moved under "More".
- A browser test used the wrong quick view label ("Quick view of" instead of "Quick view:"). Fixed in the test.
- The phone menu builds its links separately, so the new link was added there too.

## Checks

| Check | Result |
| --- | --- |
| Lint, type check | Pass |
| Unit tests | 430 passed |
| Integration tests (recent, storefront listing) | 16 passed |
| Browser tests (recent, wishlist, homepage, shop) | 80 passed, 3 skipped, 1 failed, on a fresh production build |
| The failed test, repeated | Passed 6 of 6 |

The failure was the existing phone-width filter test, which found two filter panels. It looks intermittent; the cause was not found.

**Not checked:** a visual comparison with the wireframe, retry after a failed load, a price change, switching between two accounts in one browser, and the full integration and browser suites.

## Still to do

- Run `npm run seed:content` against production, or the new wording will be blank.
- Owner review and commit. Suggested message: `Add Recently Viewed`.

# Session log: artisan and weaver management

Date: 16 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build weaver management from wireframe and instructions"
2. "build Component 2: profile editing, portfolio and public preview"
3. "build Component 3: product links and passport. Also, we won't be importing data again, so no need to worry."
4. "build Component 4: custom production queue"
5. "build Component 5: ready and automatic fulfilment"
6. "build Component 6: artisan earnings"
7. "generate logs for this session like for other sessions"

Part of the session was summarised automatically by the tool when it grew long.

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Order of work | The six components of the weaver build guide, one at a time, each asked for separately. |
| Catalogue import | Data will not be imported again, so the risk of an import overwriting edits is closed. |

### Claude's suggestions (not decisions)

All are listed by component in `decisions.md` under "Claude's suggestions, not yet decided". The ones that change behaviour or need an answer:

| Topic | Suggestion | Outcome |
| --- | --- | --- |
| Orders with only made-to-order pieces | Start packing as soon as the last one is ready. Before, they waited 10 minutes. PRD-04 gives the wait to mixed orders. | Built this way. |
| Mixed order whose ready piece was cancelled | Keep the 10-minute wait, as the existing test expects. | Built this way. |
| Earnings rule | No amounts are worked out from prices. A development-only script adds made-up figures. | Built this way. Waiting for the owner's rule, if one is wanted. |
| Earnings access | A new permission, "View own earnings", for the Artisan / Weaver role only. | Built this way. |
| Maker credit | Can be changed but not removed. Old orders keep what was bought. | Built this way. |
| Special instructions | PRD-01 asks for them, but the shop has no field. | Not built. Offered as its own item. |

## What was done

- **1. Directory and onboarding:** search, filter and add makers without a login; link a staff login to an existing maker.
- **2. Profile and portfolio:** one editor for the manager and the artisan, photo upload, order and captions, and a clear message when two people edit at once.
- **3. Product links and passport:** credit or correct a product's maker, with a review step. Checkout now saves the craft passport on each order line.
- **4. Production queue:** the manager sees all made-to-order jobs, an artisan only their own, with measurements and no customer details. Either can record a response. Jobs were already created at checkout.
- **5. Ready and fulfilment:** mark ready with confirmation; `npm run timer` in development and a protected `/api/timer` route for production; recovery at 23:59 IST.
- **6. Earnings:** a read-only screen for the artisan's own total, paid, pending and history; `npm run demo:earnings` for sample figures.
- **Server and database:** every action checks the permission on the server and takes the person from the session. No migration and no new dependency in any component. One new permission.

## Checks

Results as last run for each.

| Check | Result |
| --- | --- |
| Type check | Passed |
| Lint on `src`, `tests` and the new scripts | One warning that was there before |
| Full `npm run lint` | Errors in untracked scripts under `data/`, not from this work |
| Unit tests | 354 of 354 passed |
| Database tests, by component (maker screens, links, jobs, tracking, returns, checkout, earnings, access) | Passed |
| Browser tests (maker screens and staff sign-in), desktop | 10 of 10 passed, including a production build |
| Full database and browser suites | Not run |

## Problems found and fixed

- Some screen labels used the wrong text keys and would have been blank. A unit test caught it.
- Test cleanups failed a few times (a timing race in checkout; the order of removal for artisan logins). The test records left in the development database were removed.
- The existing returns and tracking tests can collide when run together, because both name test shoppers from the clock. Not fixed; run them one file at a time.

## Not done / still open

- The production timer is not set up: set `TIMER_SECRET` and run the Supabase Cron step in the README. The SQL has not been run anywhere.
- A production database needs `npm run setup:staff` for the new permission.
- The development database has no finished job waiting for a sample earning. Mark some ready before the demo, then run `npm run demo:earnings`.
- Special instructions are not collected at the product page, bag or checkout.
- Orders placed before Component 3 show only maker, weave and state on their passport.
- Another session was building marketing management in the same folder. Some files are shared, so check the diff before staging.

## Reminders

- Nothing was committed or staged. The owner makes all commits.
- Suggested commit message: `Add artisan and weaver management (PRD-04 J01-J06)`.
- Run `/export` to save the raw transcript, redacted, to `logs/raw/`.

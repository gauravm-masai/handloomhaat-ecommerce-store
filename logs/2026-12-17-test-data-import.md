# Session log: demo test data import

Date: 17 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a `/export`. No keys, passwords, real emails or personal data are included. The demo password lives only in the ignored `.env`. A redacted transcript can be exported with `/export` and added to `logs/raw/`.

## Prompts, in order

1. "I have added test data under data/test. Check the data and ask me questions if something doesn't make sense. We need to put this data in the system so that we can show filled pages with all functionality working."
2. Answers to Claude's questions: current dev database, import international and B2B orders as they are, keep dates as written, one shared password for all accounts.
3. "what are the review photos? what size are they needed in? I will give these photos once you share details" (plus: the database administrator's details live in `.env`; remember her; `DEMO_PASSWORD` added; funnel events OK).
4. "I have put review photos in data/test folder. Please check"
5. "Go ahead with the dry run"
6. Answers: the first two warnings (S01 and S02 as demo Access Administrators; "recompute" the colour fees), then "option B" for promised dates.
7. Answers to the five decisions: promise = CSV + 15 days is OK; keep the overdue jobs by adjusting dates; frozen order history, ₹0 replacement invoices and the order-number reset are all OK.
8. "Yes, run the import now"
9. "For the manager roles, can you not choose random names? Are these not there in CSV? Construct from them in firstname.lastname@handloomhaat.in format"
10. "generate the log for this session"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Target database | The current dev database. Additive only; existing rows are kept. |
| International and B2B orders | Import as they are, as history only. |
| Clock | Keep dates as written (reference time 16 Dec 2026 14:00 IST). The one-minute timer must not move imported orders. |
| Passwords | One shared password for all fixture accounts, from `DEMO_PASSWORD` in `.env`. |
| Funnel events | Import all 70,000, in batches. |
| Review photos | The owner supplied 50 WebP files; they are uploaded to private storage. |
| Two Access Administrators in the data | Import both as demo accounts; leave the real administrator alone. |
| Missing custom-colour fees | Recompute the fee (25% of the unit price, the app's rounding). |
| Promised dates of the 30 custom-colour orders | The CSV date plus 15 days. Job due dates follow the new promise. |
| Overdue jobs | Keep 3 overdue: those 3 jobs keep their CSV due date. |
| Order history and invoices | Frozen (no next step). ₹0 invoices for the 5 exchange replacements. Order and ticket counters reset to 1 while their tables are empty. |
| Staff emails | `firstname.lastname@handloomhaat.in`, built from the CSV names. |

### Claude's suggestions (not decisions)

| Topic | Suggestion |
| --- | --- |
| Promise rule | Add 15 days on top of the CSV date, not a flat 20 days, so the extra time the data gave international and festive orders is kept. The owner accepted it. |
| Overdue jobs | Change only the job due date, not the order dates, because shifting confirmation dates would rewrite payments, invoices, mail and events. The owner accepted it. |

## What was done

- **Checked the data.** `verify.py` passes (32 files, 111,977 rows). All 321 SKUs matched the database exactly (price, weaver, status, four flags).
- **Wrote a dry run** (`scripts/import-test-data.ts`, `npm run testdata:dry-run`). It reads the CSVs and database, reconciles totals, and writes `data/reports/test-data-dry-run.md`. It writes nothing to the database.
- **Wrote the importer** (`scripts/import-test-data-run.ts`, with shared helpers in `scripts/testdata-lib.ts`). `npm run testdata:rehearse` does everything in one transaction and rolls back; `npm run testdata:import` commits. Every row has a stable ID built from its fixture key, so a rerun adds nothing.
- **Rehearsed three times**, checked the database was unchanged each time, then **imported**.
- **Reran the import.** Row counts were identical before and after.
- **Changed the staff emails** to the name-based form on the 20 fixture rows.

## What the import contains

500 customers with accounts, 750 addresses, 150 members, 20 staff, 21 campaigns, 25 offers, 2,005 orders (2,000 originals plus 5 exchange replacements), 4,505 order lines, 2,005 invoices, 2,100 payment attempts, 30 production jobs, 100 refunds, 50 returns, 800 reviews with 50 photos, 300 tickets, 8,085 simulated mail messages, 100 audit rows and 70,000 funnel events.

Order, invoice and payment totals all equal ₹4,09,57,71,510 (4,095,771,510 paise). Tiers come out at 90 Silver, 45 Gold and 15 Platinum. Order numbers run from HH-000001 to HH-002005.

## Server and database changes, in plain words

The importer reads the CSVs, builds the same frozen copies of price, product, address and invoice that checkout builds, and inserts them in dependency order inside one transaction. Order numbers are handed out by the database in confirmation order, and invoice numbers and mail text are built from them. Points are spent from the lots that expire first. Photos upload to the private bucket only after the data commits. No schema change was made. Nothing was deleted or reset, and no mail or payment was sent.

## Corrections and findings

- The first rehearsal failed on an ambiguous column name in a check query. Fixed.
- The first type check failed on a duplicated field in a query. Fixed.
- After the promise change, the first "overdue jobs" check showed 0, because the data's job due dates differ from the order promise dates. Fixed by keeping the CSV due date for the 3 overdue jobs.
- The data's customised order lines carried no custom-colour fee, so the fee was recomputed (₹37,842 added in total across 30 orders).
- The data's promise dates for custom-colour orders were 6 to 8 days, not the 5 + 15 the rules give. This was fixed with the +15 days above.

## Checks

| Check | Result |
| --- | --- |
| `verify.py` | Pass |
| Dry run | No blockers; 2 warnings, both resolved by owner decisions |
| Rehearsals (rolled back) | Pass; database unchanged afterwards |
| Import | Committed, 0 unresolved rows |
| Rerun | No change in counts |
| Logins | The 6 demo customers and all fixture staff hashes verify with `DEMO_PASSWORD` |
| Type check | `scripts/` clean (checked on the files changed) |

**Not done:** lint and a production build for the new scripts; sign-in through the actual pages; each role's landing page; invoice downloads; the primary customer journey in a browser. Gift-coupon restoration after refunds and live promotion scope are not exercised by this data.

## Open items

- Walk through the demo journey and each staff login in the running app.
- Export this session with `/export`.
- Commit `scripts/` and `package.json` changes yourself. Nothing was committed or staged.

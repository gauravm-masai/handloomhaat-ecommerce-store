# Session log: internal sign-in and access management

Date: 16 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "I have added internal user log in and admin wireframe in `product\internal`. Build it. This user would need to be created through the backend as we have discussed. Ask me what details you need and create the user. Share the details so that I can log in and test."
2. Answers to my three questions: a **fictional** administrator name and email; **generate** the password; build **all 5 components**.
3. "yes, add the sign-in guide's landing rules"
4. "The URL for internal sign-in should be `<website>/internal`. Anything after that should take to internal log in page. And depending on who is signing-in, successful sign-in should take them to their homepage irrespective of what the initiating URL was. If the user is already signed-in, he should go to the page being requested, provided the URL exists"
5. "create the log file for this session like for other sessions"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| First administrator | Fictional name and email. Password generated into the ignored env file. |
| Scope | All five components of the access management build guide, without stopping between them. |
| Internal address | Sign-in is at `/internal`. Any address under it takes a signed-out visitor there. |
| After sign-in | Each person goes to their own home page, whatever address they started from. |
| Signed in | A requested page opens if it exists. |

The last three replace the return-to-page rule in the staff sign-in build guide. They are also in `decisions.md`.

### Claude's suggestions (not decisions)

| Topic | Suggestion | Outcome |
| --- | --- | --- |
| Custom roles | No refund processing or settings permissions, because PRD-02 J10 and PRD-07 keep those with named roles. The wireframe offered them. | Built this way. Waiting for confirmation. |
| Set-password link | Opens without signing in, because new staff have no password yet. | Built this way. |
| Unknown internal address, signed in | Go to the person's home page rather than "page not found". | Built this way. |
| Page the role does not allow | Keep "Access denied" (PRD-02 J05). | Built this way. |
| Mail Outbox screen missing | `npm run staff:mail` shows a set-password message, in development only. | Added. |

## What was done

- **Wireframes:** they were in `brand/wireframes/internal/`, not `product/internal`.
- **Staff sign-in:** separate from shopper sign-in, with its own tables and cookie. Generic failure message, 15-minute pause after 10 failures, sessions end after 30 idle minutes or 8 hours.
- **Access Administrator workspace:** staff accounts (create, edit, deactivate, reactivate, send set-password link), roles (12 defaults and custom ones, with retirement), role assignment with a preview of permissions, two read-only AI agents, and audit entries.
- **Addresses:** first built under `/staff`, then moved to `/internal` on the owner's instruction. Shop pages moved into `src/app/(store)/` so internal pages have no shop header or footer. Shop addresses are unchanged.
- **Database:** no migration. `npm run setup:staff` added the permissions, the 12 roles, two AI identities and the one administrator. The password was written to `.env` and never displayed.
- **No new dependencies.**

## Plain-words flow (for the demo)

- **Sign in:** the server checks the password, reads the person's current permissions from the database and picks their home page.
- **Save roles:** the server takes the actor from the session, not the browser, and checks that they may assign roles. It refuses protected accounts and roles. It then updates `staff_role` and writes the old and new roles to `audit_log` in one transaction, so both are saved or neither is.

## Evidence

Final state, after the move to `/internal`:

- Type check passed.
- Lint on `src`, `tests` and `scripts`: one warning in the catalogue import, not from this work. The full `npm run lint` also reports 14 errors in scripts under `data/catalog/`.
- 304 unit tests passed.
- 13 access integration tests passed.
- 6 staff browser tests passed (desktop), including a production build and a check for sideways scroll at 360, 768, 1280 and 1440 px.

Earlier in the session, before the two address changes:

- 60 existing browser tests (home, shop, sign-in, cart, checkout; desktop) passed after the shop pages were moved.

## Failed attempts and corrections (kept on purpose)

- One shell command that wrote many files at once was too long for Windows and did not run. The files were written one at a time.
- Real bug found by a browser test: opening a staff record within 0.3 seconds of typing a search closed it again. Fixed.
- At 360 px the staff page scrolled sideways, because a hidden column label escaped the table's scroll box. Fixed.
- Two browser tests failed because of the tests themselves: one reloaded before a save had finished, one matched two table cells. Both corrected.
- The first sign-in screen missed the shield icon, the 43% brand panel and the gold rules in the wireframe. Added when the sign-in build guide appeared during the session.
- The guide's "return to the page you asked for" rule was built, then removed when the owner decided that sign-in always goes to the home page.

## Not done / still open

- The sign-in screen was not looked at again after the icon and layout fix.
- The other integration tests and the mobile browser tests were not run. The shop browser tests were not rerun after the address changes.
- Staff with no workspace see "No workspace available". Catalog management is not started, though its wireframe and guide are now in the folder.
- Giving someone the Artisan / Weaver role does not yet link them to a weaver profile.
- There is no Mail Outbox screen.
- A production database needs `npm run setup:staff` run once.
- The staff sign-in build guide still describes the old return-to-page rule.
- Browser and integration tests leave their audit log entries in the development database, because the log cannot be deleted from.

## Reminders

- Nothing was committed or staged. The owner makes all commits.
- Suggested commit message: `Add internal sign-in and access management`.
- Run `/export` to save the raw transcript, redacted, to `logs/raw/`.

# Session log: FAQ and Terms and Conditions

Date: 17 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a `/export`. A redacted transcript, built from the session file, is kept locally in `logs/raw/` (not committed). No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "Build FAQ and Terms and Conditions as static pages from wireframe and instructions"
2. "Remove Review Draft. Put business and grievance contacts as Customer Support details"
3. "Put the date as 1 Jan 2026"
4. "generate logs for this session"
5. "Add the FAQ and Terms decisions to decisions.md"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Scope | Build the FAQ and Terms pages from their wireframes and build guides. |
| Draft wording | Remove "Review draft" from the Terms page. |
| Contacts | Business and grievance contacts are Customer Support. |
| Effective date | 1 January 2026. |

The build guides asked for a stop between the two pages, and for the Terms to stay in review until approved. My prompts asked for both pages and then removed the draft label.

These are now recorded in `decisions.md`, with Claude's choices marked as not yet decided.

### Claude's suggestions and choices (not decisions)

| Topic | Choice |
| --- | --- |
| Words | Stored in the existing `ui_string` table. Help and FAQ read the same five answers. |
| Claims | Image search, AI colour previews and saved measurements left out: they are not built. |
| Stitching | Terms state ₹799 or 10%, whichever is higher. The wireframe left it out. |
| Contacts | No phone number or email exists in the project, so none was invented. |
| Woven pattern | Left out: there is no approved artwork. |
| Rendering | Built by the server on each request, not at build time, because the words come from the database. |

## What was built

- `/help/faq`: 30 questions in 8 topics, search, popular searches, expand all. Answers open without JavaScript.
- `/terms`: 14 sections, contents rail, print or save as PDF, effective date, Customer Support contacts.
- Links in the footer, on Help and at checkout (new tab).
- The Help page and its loading screen moved to `help/(centre)/`, at the same address.
- Site header and footer are hidden when printing.
- No server action and no database migration. Page wording added to the development database.

## Corrections and failed attempts

- One command to write all the files was too long for Windows. Nothing ran; the files were written in smaller steps.
- A browser test expected the wrong number of open answers: one opened earlier correctly stays open. Fixed in the test.
- One mobile FAQ test then failed once. It passed alone and 144 of 144 times when repeated. The cause was not found.
- To replace draft wording, 10 rows added earlier that day were deleted from the development database (checked to be development) and seeded again. The one-off script was removed.

## Checks

| Check | Result |
| --- | --- |
| Lint | Pass |
| Type check | Pass (not repeated after the effective date line) |
| Production build | Pass (run by the browser tests) |
| Unit tests | 435 passed |
| Browser tests for the two pages | 18 passed |
| Support, checkout and home browser tests | 42 passed, 4 skipped |
| Look | Screenshots of both pages and Terms print view, before the draft wording was removed |

**Not checked:** a keyboard-only pass, text zoom, the integration tests and the full browser suite.

## Still to do

- Run `npm run seed:content` against production, or both pages will be blank there. The seed does not overwrite existing rows.
- Confirm the effective date: 1 January 2026, or 2027.
- A guest cannot raise a grievance, since chat and tickets need sign-in. A real store needs a public email or phone number.
- Orders do not record which version of the Terms applied. That needs a database change.
- Owner review and commit. Suggested message: `Add FAQ and Terms and Conditions`.

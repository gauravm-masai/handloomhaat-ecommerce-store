# Session log: aftercare pages (order tracking, returns and exchanges, support centre)

Date: 15–16 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build after care pages. make sure to read the wireframe as well as .md file for these pages for instructions. implementation should align with wireframe. if there is a conflict with PRD, ask me to resolve it"
2. Two answers to my questions: build **Slice 1: tracking + cancel**; and use **Gemini per the PRD** for the support chat, not the wireframe's rule-based replies.
3. "build slice 2" (returns and exchanges)
4. "build slice 3" (support centre)
5. "are logs already generated?" then "generate logs for this session like previous sessions"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | Build from `HandloomHaat-Aftercare.html` and its Build Guide, aligned with the wireframe. Ask before resolving any conflict with a PRD. |
| Slicing | Three slices, in the Build Guide's order: tracking and cancel, then returns and exchanges, then the support centre. |
| Support chat | Gemini, as the PRD says. The wireframe's rule-based replies were not used. |

### Claude's suggestions (not decisions)

| Topic | Suggestion | Outcome |
| --- | --- | --- |
| Conflicts | I read the wireframe against PRD-01 J19–J28, PRD-04, PRD-06 and the architecture and found no direct conflict. | Nothing to resolve. |
| Packing stage | Show "Packing" as the minute between the 10-minute wait ending and "Packed", as the wireframe does, using an event rather than a fifth order status. | Built. |
| Return whole line | A return or exchange takes the whole line; one request per line, ever. | Built. Owner to confirm. |
| Exchange credit | Credit the original paid amount. A price change since purchase is not reconciled. | Built. Owner to confirm. |
| Clear claims | The AI Customer Support Agent accepts a clear claim at receipt; Finance still decides every refund. | Built. Owner to confirm. |
| Chat design | No tool-calling loop. The server writes the facts, the model only words the answer, and the chat never cancels or returns anything. | Built. Owner to confirm. |
| Fixed-rule replies | Another order's number, and a request for a person, are answered by fixed rules with no AI call and no allowance used. | Built. Owner to confirm. |
| Support bucket | The masters bucket only accepts images, so support files use a new private bucket `handloomhaat-support`, created on first use. | Built. Owner to confirm. |
| Gemini model | `gemini-3.5-flash-lite`, set by `GEMINI_MODEL`, called over HTTPS with no new dependency. | Built. |

## What was built

**Slice 1: tracking and cancellation**
- `/orders` (list, empty state) and `/orders/[id]` as the tracking page: stage track (Placed, Being made, Ready, Packing, Packed, Shipped, Delivered), per-line status and refund state, order summary, address, live refresh every 5 seconds, offline notice, saved measurements still shown. After checkout the page shows a "placed" notice.
- Shipping engine: packing 10 minutes after confirmation (setting), a mixed order 10 minutes after its last made-to-order piece is ready, then packed, shipped and delivered one minute apart, one mail per milestone, catch-up for a late timer. `markJobReady` is ready for the weaver screen.
- Cancellation of ready lines before packing, rechecked under a lock; one idempotent refund request; made-to-order lines never cancellable.
- Checkout now creates one production job per made-to-order line and sets the packing time for ready-only orders.

**Slice 2: returns and exchanges**
- `/returns` (and `/help/returns` redirects to it), request dialog with a review step, photo evidence (real type and 3 MB checked on the server, private bucket), seven India calendar days (day 7 allowed, day 8 not), reasons limited for made-to-order pieces.
- Pickup, receipt and acceptance one minute apart. A return raises a refund request for Finance; an exchange places a linked replacement order with the original payment as credit, fulfilled like any new order.
- Tracking page links to the request and shows "Replacement for HH-…".

**Slice 3: support centre**
- `/help` rebuilt: chat with order and item selectors, quick questions and the shared 20-a-day allowance; "Create a ticket" and "Request human assistance"; My tickets with a conversation dialog, reply, one rating, reopen under the same number. Guests see the FAQs and a sign-in prompt.
- Gemini gateway (`store: false` on every request, one error type), allowance reserve/settle/release, facts built on the server from the shopper's own records, transcript saved, tickets with idempotent keys, high priority for payment, safety and legal, private file upload (photo or PDF, 3 MB).

## Files

New: `src/modules/fulfilment/`, `src/modules/returns/` (`cancel`, `rules`, `advance`, `service`, `evidence`, `actions`), `src/modules/orders/service.ts`, `src/modules/ai/` (`gemini`, `quota`), `src/modules/support/` (`rules`, `chat`, `tickets`, `attachment`, `storage`, `options`, `actions`), `src/components/orders/`, `src/components/support/`, `src/app/orders/` (`page`, `layout`, `error`, `loading`), `src/app/returns/page.tsx`, `src/app/help/` (`layout`, `error`, `loading`, `returns/page.tsx`), `src/app/api/returns/route.ts`, `src/app/api/support/chat/route.ts`, `src/app/api/support/tickets/route.ts`, `scripts/demo-resolve-ticket.ts`, migration `20261218000000_return_evidence`, and tests `fulfilment-rules`, `return-rules`, `support-rules` (unit), `aftercare-tracking`, `aftercare-returns`, `aftercare-support` (integration), `aftercare.spec.ts`, `returns.spec.ts`, `support.spec.ts` (browser).

Changed: `src/modules/checkout/service.ts` (jobs and packing time), `src/app/orders/[id]/page.tsx` (now tracking), `src/app/help/page.tsx`, `src/app/account/page.tsx` (My orders section), `CheckoutForm.tsx` (`?placed=1`), `prisma/schema.prisma`, `data/content/strings.json` and `settings.json` (new `after.*`, `returns.*`, `support.*` keys; `fulfilment.packingWaitMinutes`, `ai.sharedDailyLimit`), `package.json` (`demo:resolve-ticket`), `tests/support/db.ts` (cleans the new tables), `tests/e2e/checkout.spec.ts`, and the two string-copy unit tests (cover the new folders).

## Plain-words flow (for the demo)

- Reading an order first moves that one order through any due shipping steps, then reads it, so the page is never behind. The one-minute timer does the same for every order.
- Cancel: the server locks the order, checks the rule again, marks the lines cancelled and writes one refund request, an event and a mail in one transaction. If packing started in the meantime the cancel is refused.
- Return: the server checks delivery, the seven days, the reason and that no request exists, saves the request and the photo, then pickup, receipt and acceptance follow on the clock. Refund: only a request is raised. Exchange: a new order is placed with the original payment as credit.
- Chat: the server checks the order is the shopper's, takes one message from the allowance, writes the facts, asks Gemini, saves both messages, and gives the allowance back if Gemini fails.
- Database changes: one migration adds `return_request.note` and the `return_evidence` table. No other schema change.

## Evidence

- Lint on `src`, `tests` and the demo script, type check and production build: clean.
- Unit tests: 233 passed. Integration: tracking (8), returns (7) and support (12) passed; the existing checkout integration test (9) also passed.
- Browser tests (port 3177, desktop and 360 px): tracking, returns and support specs passed; the existing checkout spec (12) passed. They cover no horizontal overflow, the cancel dialog and a cancel that loses to packing, a refused fake photo or PDF that keeps the form, a real upload, one ticket per submission, rate and reopen, another shopper seeing nothing, and guests getting 401.
- A direct call to Gemini returned a correct `[HANDOFF]` for an unanswerable question. The browser chat test accepts either an answer or "AI is not available right now", so it does not prove a real answer on every run.
- Not measured: Lighthouse scores, and a visual comparison with the wireframe.

## Failed attempts and corrections (kept on purpose)

- The development catalogue was empty when I started, so the existing checkout tests could not run. My tests build their own small catalogue and remove it. The owner's catalogue import finished during the session and the checkout tests then passed.
- The first integration runs timed out at 5 seconds (remote database); fixed by raising the timeout in the file. A weaver code clash and a missing category in my test data were fixed the same way.
- Wrong test locators: the cancel dialog's name changes when it refuses, and the return dialog's name changes on the review step. Fixed in the tests, not the app.
- Port 3100 was already in use by a process I did not start, so I left it alone and used port 3177.
- A shell mistake (a missing folder) meant the three support components were not written the first time; I wrote them again.
- A server-actions file must export plain async functions; my first version exported constants and the build failed. Fixed.
- The lint rule against impure calls rejected `Date.now()` in a handler; replaced with a counter.
- Gemini: `gemini-2.5-flash` is closed to new users on this key, and the Interactions API needs a step list, not a turn list. Both found by probing the API and fixed.
- The masters bucket refused PDFs ("mime type not supported"), found by the browser test. Fixed with the new support bucket.
- `npm run lint` over the whole repository still fails on `data/catalog/batch-4/generate-batch05.cjs` (`no-require-imports`). It is the owner's file and not part of this work.
- A Node warning about overlapping database queries appears in test runs. It comes from the database driver and is not investigated.

## Not built (out of scope for these slices)

- Staff pages: the Human Support queue and replies, Finance refund decisions, and staff access to return photos and support files.
- Points reversal on cancellation or refund; the deactivation check for open claims.
- The 23:59 IST fallback for starting shipping; the Supabase one-minute timer call to `advanceDueWork`; the weaver's "mark ready" screen.
- Part-quantity returns; reconciling a price change on an exchange.
- "Restore the selected FAQ after sign-in"; stylist and image search (they will share the same allowance).

## Reminders

- Nothing was committed or staged. The owner makes all commits.
- Run `npm run seed:content` on any other database to load the new strings and settings. It only adds.
- The migration `20261218000000_return_evidence` is applied to the development database. Apply it to production with `npm run db:migrate`.
- The private bucket `handloomhaat-support` now exists in the development Supabase project.
- To demo rating and reopen, run `npm run demo:resolve-ticket -- T-000012` (needs `APP_ENV=development` in your own `.env`).
- Run `/export` to save the raw transcript, redacted, to `logs/raw/`.

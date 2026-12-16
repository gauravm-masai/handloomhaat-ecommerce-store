# Session log: customer support

Date: 16 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build customer support"
2. "build the next support component"
3. "build the next support component"
4. "build the next support component"
5. "build the next support component"
6. "fix the failing integration tests"
7. "I dont understand the issues. Can you explain more and also recommend a solution?"
8. "yes, create the term automatically when a product is published"
9. "generate logs for this session"

Part of the session was summarised automatically by the tool when it grew long.

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | The customer support build guide, one component at a time. |
| Missing terms | Create the term automatically when a product is published. |

### Claude's suggestions (not decisions)

Recorded in `decisions.md` for each component. The main ones:

| Topic | Suggestion |
| --- | --- |
| Chat retention | A chat is stored only when a ticket is made from it (PRD-09 over `Architecture.md`). |
| Late and made-to-order return claims | Held for a support executive to approve or decline. |
| Finance | One open payment question per ticket. Finance sees the order and payments, never the chat. |
| Refund requests | Per order line, with the amount worked out by the server. |
| Resolving | Blocked while a question, information request, return, replacement or refund is open. |
| Silent customers | The ticket stays open; nothing closes on its own. |
| Packing wait | Not below 10 minutes on the settings screen, following PRD-06. This replaces the earlier suggestion that it can be shortened for a demo. |
| Order timing | An order keeps the packing wait and shipping step it was bought under. |

## What was built

1. **Support queue and access:** queue, claiming, replies, information requests, private notes and private attachments. Already committed by the owner in "Add Catalog Management and Marketing Management".
2. **Shopper help, AI chat and ticket history:** chat is not stored until a ticket is made; replies can carry a file.
3. **Orders and aftercare:** read-only orders and returns for staff, and review of late or made-to-order claims.
4. **Finance coordination:** payment questions, a Finance workspace, support refund requests and a read-only refunds list.
5. **Resolution and settings:** resolve with a summary, reopen as a new round with its own rating, and an operational settings tab.
6. **Catalogue terms:** publishing a product now creates any missing weave, fabric, state, region, occasion or colour entry.

**Server and database:** each staff action checks the permission on the server, and ticket changes check ownership. The browser never sends an amount. Two additive migrations were applied to the development database: `20261222000000_payment_question` and `20261223000000_ticket_interaction`. No new dependency.

## Files

New: `src/modules/support/` (`transcript.ts`, `orders.ts`, `finance.ts`, `resolve.ts`, `settings.ts`, `settings-fields.ts`), `src/modules/returns/review.ts`, `src/modules/catalog/terms.ts`, support and finance pages under `src/app/internal/`, `src/components/staff/support/`, `src/components/staff/finance/` and the two migrations.

Changed: the support, returns, fulfilment, checkout, orders and catalogue publishing code, `prisma/schema.prisma`, shopper help components, `data/content/strings.json`, the `test:integration` script in `package.json`, tests and `decisions.md`.

## Checks

Results as last run for each.

| Check | Result |
| --- | --- |
| Type check and production build | Passed |
| Lint on `src` and `tests` | One warning that was there before |
| Unit tests | 363 of 363 passed |
| Integration tests | 221 of 221 passed, about 9½ minutes |
| Browser tests: support, returns, aftercare, checkout and some staff | 32 passed, 6 desktop-only skipped on mobile |
| Browser tests: staff catalogue (desktop), after the terms change | 6 of 6 passed |
| Full browser suite | Not run |

## Problems found and fixed

- A replacement order holds the customer's money as credit, so cancelling it requested a refund of zero. It now uses the amount originally paid.
- The chat's answer check had trusted amounts the shopper typed. It now checks records only.
- Two ticket actions locked records in the opposite order to a return decision, which could have blocked each other.
- 15 integration tests failed because test files ran in parallel on one shared database with a 5-second limit. The script now runs one file at a time with longer limits.
- One test expected terms for members-only products. It now uses the same visibility rule as the store.
- Publishing test products left "Test" menu entries in the development database. They were removed and the test now cleans up.
- A command was once built wrongly and hung; it was stopped. One very large command was rejected for its length and was saved as a script instead.
- In Component 4, the acceptance criteria were not stated before coding, against the working agreement.

## Not done / still open

- Refund processing (PRD-07) is not built, so a ticket whose order has a pending refund cannot be resolved.
- Virtual try-on is not built; its daily limit can be set but has no effect.
- A new term has no description, and no staff screen for writing one was seen.
- PRD-09: the AI provider's retention setting was not verified and there is no AI pause switch.
- `Architecture.md` still says all chats are saved. Chats saved earlier remain in the database.
- The new staff screens were not reviewed by eye, and the build guide's screenshots were not taken.
- Production still needs `npm run db:migrate` and `npm run seed:content`.

## Demo steps

1. As a shopper, open Help, ask a question and hand off to a ticket.
2. Sign in at `/internal` as Human Support, take the ticket, reply and add a private note.
3. Ask Finance a payment question; answer it as the Finance Manager.
4. Resolve a ticket that has no pending refund; as the shopper, rate it and reopen it.
5. Publish a product with a new weave and show it in the header menu.

## Reminders

- Claude did not commit or stage anything. The owner makes all commits.
- The untracked wireframe files in `brand/wireframes/` were not made in this session; check them before staging.
- Suggested commit message: `Add customer support`.
- Run `/export` to save the raw transcript, redacted, to `logs/raw/`.

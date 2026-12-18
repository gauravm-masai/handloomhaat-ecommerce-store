# Session log: PRD-09 AI guardrails, 18 Dec 2026

Written by Claude Code as a summary of the session. It is not a raw `/export`. Run `/export`, redact it and add it beside this file if the raw transcript is needed.

## Requests, in order

1. "I have put AI guard rails as PRD in product. Can you check and confirm that guard rails have been implemented and are in place?"
2. "Run the Enforce-PRD-09 task now" (`product/Claude-Code-Enforce-PRD-09.md`).
3. "Are the changes in both the repositories?"
4. "handloomhaat-store is vercel deploy version. Make the note in Claude.md. Going forward, all code changes need to be made in both repositories. Other changes go only in main repository."
5. "generate log for this session"

## 1. Audit result (before any change)

Read `PRD-09-AI-Governance-Guardrails-Data-Privacy.md` and the enforcement prompt, then inspected `src/modules/ai/`, the eight AI services, the Prisma chat tables and the tests. Reported honestly that the guardrails were **only partly in place**.

Already built: one Gemini adapter sending `store: false`; server-side AI consent and age checks; consent re-checked after the model answers; atomic shared 20 and try-on 5 allowances with retry de-duplication and release; stylist and unticketed support chat not stored (signed chat held in the browser); support facts limited to the shopper's own order; fixed handoff rules; no model action on refunds or shipping.

Gaps found:

- No global AI pause or per-feature switch.
- No feature registry or shared enforcement layer; eight modules each imported the adapter.
- Scope control relied on prompts.
- No provider evidence (model names, retention, abuse-monitoring disclosure).
- No T01-T12 acceptance tests mapped to the PRD.
- Legacy `chat_conversation` and `chat_message` tables still in the schema.

Correction made during the audit: the stylist's output validation was stronger than first stated (picks are resolved to catalogue codes and the prose is checked).

## 2. Implementation (Enforce-PRD-09)

New files (main repository):

| File | Purpose |
|---|---|
| `src/modules/ai/registry.ts` | Typed list of the 8 live AI features and one planned feature (`internal_assistance`, off). Unregistered features are refused. Pure `decideFeature` handles pause, per-feature switch and defaults. |
| `src/modules/ai/gateway.ts` | The only code that calls the Gemini adapter. `generateFor` and `generateImageFor` check the pause and feature switch on every call. Unreadable settings mean "off". |
| `src/modules/ai/scope.ts` | Fixed pre-AI checks: off-topic tasks, claims of staff authority, requests for other people's orders, "ignore your rules". |
| `tests/unit/ai-governance.test.ts` | Registry, pause, scope and architecture tests (Gemini address only in `gemini.ts`; generators imported only by `gateway.ts`; `store: false` on both requests; chat tables written only by `tickets.ts`). |
| `tests/integration/ai-guardrails.test.ts` | Scope, ownership, pause, failure release, quota and storage tests against the development database with a fake Gemini and two synthetic shoppers, removed afterwards. |

Edited: the support chat, stylist, image search, colour preview, colour words, try-on, weave story and review summary services. Each now uses the gateway. A paused or off feature returns "AI is not available right now" before any allowance is reserved or photo opened. Support chat and stylist turn away off-topic and authority-claim messages with fixed replies, no AI call and no allowance used. Authority claims get the same reply as an order that is not theirs.

How to pause AI without stopping shopping: set `AI_PAUSED=1`, or add a `setting` row `ai.paused` = `true`. One feature: `ai.feature.<id>` = `false`. No staff screen exists for this yet.

Difficulties:

- The first integration run failed on the `customer_email_lower` constraint (test emails were not lower case). Fixed.
- A 25-way parallel quota test exceeded the connection pool. Replaced with 8 parallel requests against 4 free slots.

## 3. Verification

| Command | Result |
|---|---|
| `npm run lint` | passed, no warnings |
| `npm run typecheck` | passed |
| `npm run test:unit` | 65 files, 549 tests passed |
| New integration test | 9 tests passed |
| Existing AI integration tests (stylist, image search, colour preview, try-on, weave story, support, reviews) | 6 files, 44 tests passed |
| `npm run build` | passed |

Not run: Playwright e2e tests. T03-T05, T07, T08 and T10 are covered only by existing per-feature tests, not mapped line by line.

## 4. Two repositories

Found a second repository, `handloomhaat-store`, the Vercel deploy version. Its `src/` was behind main for the AI services. The user chose to make its `src/` match main.

- Copied 11 files (3 new, 8 edited) into `handloomhaat-store/src/modules/`. A folder comparison then showed no differences in `src/` apart from the generated Prisma client. Prisma schema and `package.json` were already identical.
- Not built or tested there (no `node_modules`). The files are identical to the verified main copy.
- Added a "Two repositories" section to `CLAUDE.md`: code changes go in both repositories; documents, PRDs, tests, logs, decisions, `CLAUDE.md`, `README.md` and scripts only in main; never commit, stage or push.
- Saved the rule to Claude's memory.

## Decisions and open items

Decisions by the user:

- Mirror main's `src/` into the deploy repository (option "Copy main's src files").
- Going forward, code changes go in both repositories.

Suggestions made by Claude, not yet decided:

- The live features stay on by default. Only future features are default-off. Say if the live ones should be off by default.
- A staff screen for the pause switch.

Open:

- Provider verification (DATA-04): model names, retention terms and the abuse-monitoring disclosure are unrecorded, so live use is unverified.
- Legacy chat tables: contents of the development and production databases not inspected.
- Mixed requests rely on the prompt for the shopping-only answer.
- `ai.paused` adds a small database read on every AI call.
- Nothing is committed in either repository.

No keys, passwords or personal data are in this log.

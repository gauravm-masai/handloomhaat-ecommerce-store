# Session log: virtual try-on

Date: 17 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "build virtual try-on from wireframe and instructions"
2. "generate log for this session"
3. "add the try-on suggestions to decisions.md"

Part of the session was summarised automatically by the tool when it grew long.

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Source | The Virtual Try-On wireframe and build guide. |
| Scope | Build virtual try-on now. |

### Claude's suggestions (not decisions)

Recorded in `decisions.md` as not yet decided.

| Topic | Suggestion |
| --- | --- |
| Uploads | Follow the approved media policy (JPEG, PNG or WebP, shrunk in the browser to under 3 MB), not the wireframe's 10 MB placeholder. A source file of up to 10 MB can still be chosen. |
| Model | `gemini-nano-banana-3`, as in the proof of concept. `GEMINI_IMAGE_MODEL` can change it. |
| Retries | A repeated request is refused, because no preview is kept to send again. A failed one does not count. |
| Cancel | A preview already being made may still count; the page says so. |
| Other colours | If the try-on picture shows another colour, the chosen variant's own picture is sent instead. |
| Choosing sarees | Up to five eligible pieces, the same weave first. The photo is kept while switching. |

## What was built

A `/try-on` page, reached from **Try it on** on eligible product pages.

- Signed-in adults only, by date of birth, checked on the page and on the server.
- A consent box that starts unchecked, photo upload from file, and remove and end-session controls.
- Five previews a day (India time), apart from the shared 20 AI messages.
- Saree and custom colour only, labelled as an AI illustration. No blouse design or stitching in the picture.
- Download, share, and add to bag with the product and options only.
- Blocked states for guests, under-18s, ineligible products and AI being unavailable.

**Server and database:** ticking the consent box records the time on the customer's row; unticking clears it. A preview request checks the account, age, consent and product, reserves one preview in `ai_usage`, sends the photo and saree picture to Google with `store: false`, checks consent again and returns the result. Neither picture is saved or logged. A successful preview also records a try-on step for the funnel report.

No migration and no new dependency. 56 pieces of page text were added to the development database. `README.md` and `.env.example` were updated.

## Checks

| Check | Result |
| --- | --- |
| Lint and type check | Passed |
| Unit tests | 412 of 412 passed |
| Production build | Passed |
| Try-on database tests (fake Gemini) | 5 of 5 passed |
| Try-on browser tests (desktop and 360 px, stubbed AI reply) | 4 of 4 passed |
| One real Gemini call with two catalogue pictures (billed) | Image returned in 13 seconds |
| Real shopper photo or custom colour with the real model | **Not tried** |
| Keyboard-only and screen reader check | **Not done** |
| Full database and browser test suites | **Not run** |
| Live site | **Not checked** |

## Failed attempts and corrections

- The wireframe file was too large to read because of embedded pictures; a copy with them removed was read instead.
- Lint rejected a state change made directly inside an effect on the new page. The price is now stored with the choices it was for.
- The database test's sample product lacked fields a published product must have. The test data was fixed.
- The browser test picked the footer's "Sign in" link instead of the page's. The test was fixed.

## Still open

- Nothing from this session is committed.
- Try try-on with your own photo.
- There are no approved blouse reference pictures, so none are shown.
- The "missing birth date" state in the guide cannot happen, because sign-up requires the date.
- Production needs `npm run seed:content` (which may also add back deleted starting content, so check first) and `GEMINI_API_KEY` from a billed Google project.
- `decisions.md` says to build try-on only after the core journey works on the live site; that was not checked.
- The wider PRD-09 controls, such as a global AI pause, are not built.
- The proof-of-concept scores in `poc/try-on/README.md` still await review.

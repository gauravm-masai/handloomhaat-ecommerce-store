# Session log: AI feature review fixes (items 1 to 20)

Date: 18 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

Each prompt was a numbered list of review findings, pasted from the review.

1. AI personal stylist, items 1 to 5.
2. AI image search, items 6 to 8.
3. Virtual try-on, items 9 to 13.
4. AI colour customisation, items 14 to 17.
5. AI customer support, items 18 to 20.
6. "generate log for this session"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Scope | Fix the 20 review findings across the five AI screens, one screen at a time. |

### Claude's choices (for the owner to confirm or change)

| Topic | Choice |
| --- | --- |
| New wording | New string keys instead of editing existing text, so no migration is needed. Seed with `npm run seed:content` (adds only). Old `stylist.left` replaced by `stylist.allowance`. |
| Reset time | One wording everywhere: "The allowance resets at midnight India time." (same as support chat). |
| Natural-language colour (14) | Gemini turns the words into one `#rrggbb` colour. It costs one of the shared 20 messages and is given back if no colour comes out. Only the cleaned words are sent. Nothing is saved. |
| Consent box (14, 16) | The saved AI consent box moved to the "describe a colour" block so it is asked once, above both AI features. |
| Try-on entry (13) | A "Try on" header link and a list of all try-on-enabled sarees at `/try-on` with no product. Guests may browse the list. |
| Human assistance vs ticket (20) | Both create the same ticket for Human Support. The only difference is a `humanAssisted` flag. The text says so and promises no response time. |
| Order list (18) | Raised from the latest 20 orders to the latest 100, since search makes that usable. |

## What changed

| # | Screen | Change |
| --- | --- | --- |
| 1 to 5 | Stylist | "X of Y messages left", reset time, photo format and size line, product card for "Style this with AI", consent scope note. |
| 6 to 8 | Image search | Drag-and-drop area beside the file picker, reason the picker is locked, reset time. |
| 9 to 13 | Try-on | Stitching and custom colour charges and days before choosing, expected delivery, colour swatches, consent-saving explanation, header link and all-sarees page. |
| 14 to 17 | Colour studio | Colour from words (`/api/colour-words`), allowance shown before the first preview, "On your device, no AI" and "AI" badges, "Try this on me" link. |
| 18 to 20 | Support | Searchable order picker showing number, date and products, and an explanation under each help button. |

Main files: `StylistStudio.tsx`, `ImageSearch.tsx`, `TryOnStudio.tsx`, `try-on/page.tsx`, `SiteHeader.tsx`, `Studio.tsx`, `ColourWords.tsx`, `AiColour.tsx`, `ColourStep.tsx`, `colour-words.ts`, `colour-rules.ts`, `OrderPicker.tsx`, `SupportCentre.tsx`, `strings.json`.

## Checks

| Check | Result |
| --- | --- |
| Type check | Pass after every item. |
| Lint (changed folders) | Pass. |
| Unit tests | Pass (510 at the last run). New tests for the colour reply parser. |
| Production build | Pass. |
| Playwright e2e and live AI | Not run. Studio and stylist e2e expectations were updated for the new wording. |

## Not done

- New strings are in `data/content/strings.json` only. Run `npm run seed:content` before checking the pages.
- Nothing was viewed in a browser. Swatch pictures depend on staff having added media to each colour.
- Nothing was committed or staged.
- The support limit message still says "renew" where the new lines say "resets".

## Corrections and failures

- A lint error (reading a ref during render) on the first colour-words design was fixed by passing the words box as a plain element and syncing the picker with an effect.
- The studio e2e test had to change: the preview button is now disabled until the AI box is ticked.

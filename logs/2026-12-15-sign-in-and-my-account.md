# Session log: sign-in, My Account and the editorial picture

Date: 15 Dec 2026 · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript beside it if the raw record is needed. No keys, passwords, emails or personal data are included.

## Prompts, in order

1. "I have added my account and login. Go ahead and build them" (the Login and My Account wireframes and build guides in `brand/wireframes/`)
2. "exclude these files from tests going forward" (`src/modules/media/image-processor.ts` and `scripts/generate-zoom57.cjs`), and "Restore the editorial picture layout from the approved Login wireframe" using `HH-SAR-001`, from a database placement editable by the Marketing & Loyalty Manager, on sign-in, registration and recovery, with the form-only fallback kept
3. "create the decision log for this session"

## Decisions

### Mine (the owner's)

| Topic | Decision |
| --- | --- |
| Scope | Build the Login and My Account wireframes: sign in, guest return, sign out, create account, password reset, and the first My Account slice (details, password change, close account). |
| Unrelated files | Exclude `src/modules/media/image-processor.ts` from the hex-colour test and `scripts/generate-zoom57.cjs` from lint. |
| Editorial picture | Restore it. Initial artwork is the front image of `HH-SAR-001`. It comes from a database placement owned by the Marketing & Loyalty Manager. Product name, weave, state and weaver are resolved from the product. Same layout on sign-in, create account and recovery. Keep the form-only fallback. Hardcode neither the product nor the image path. |

### Claude's choices filling gaps (for review)

Sign-in and accounts
- Real sign-in replaces the demo shopper. `getShopperId` reads the Better Auth session, checks the account is active and the session is under 30 days old. `ALLOW_DEMO_SHOPPER` removed.
- No public `/api/auth` route. Forms post to server actions that call Better Auth, which is where the pause and generic failure are enforced.
- Every sign-in failure reads the same (wrong password, unknown email, closed or paused account). The message states the 10-failure, 15-minute pause so the pause reveals nothing.
- The pause is a count on the customer row (`failed_sign_in_count`, `locked_until`). Paused accounts are not password-checked. Success or reset clears it.
- "Common passwords" is a short built-in list of about 70 plus a repeated-character rule; a bigger list can replace it.
- Reset links are my own tokens, not Better Auth's: only a SHA-256 fingerprint is stored, the link goes only to `mail_message`, expiry 30 minutes, a new request cancels older links, and one delete is the gate so two simultaneous uses cannot both win. Use sets the password, ends all sessions and clears any pause.
- Password change uses Better Auth, asks for the current password and ends other sessions. A wrong current password does not count towards the pause.
- Closing an account re-asks the password and a tick-box, locks the customer row, refuses while an order is placed, packed or shipped or a return or refund is open, then sets DEACTIVATED, the erase date (setting `privacy.eraseAfterYears`, 8) and removes sessions. Nothing is erased.
- A successful password change shows its confirmation through a redirect (`/account?notice=password`) because the renewed cookie remounts the form.
- After sign-in a shopper may only be sent to listed routes (`safeReturnPath`); anything else goes to My Account.
- Date of birth must be a real date after 1900 and not in the future (India date). No age limit at sign-up; 18+ stays with try-on.
- Not in this slice: addresses, measurements, preferences and consents, order list, wishlist, points, tickets, reviews.
- New dependency: `better-auth` (already in the stack).

Editorial picture
- Placement slot `auth.editorial`, `targetType` product, `targetRef` a product code, seeded in `data/content/home.json`. The picture is the product's cover (front) image.
- A placement whose product is missing, unpublished, member-only or without a picture is skipped. None usable means the form shows alone.
- No staff screen exists yet for the Marketing & Loyalty Manager, so until one does the placement is changed in the `placement` table.
- Layout: 49/51 above 820 px; a 120–205 px strip below it, hiding the state/weave line but keeping name and weaver.
- Deviation from the wireframe: site header and footer are kept on these pages. Open question for the owner.

## Evidence

- Lint and typecheck clean. Unit 158 pass. Integration 73 pass (14 account rules, 3 editorial placement). Browser suite on a production build: 121 passed, 1 skipped, desktop and mobile.
- Account journeys covered: guest return, same-product return, outside destinations ignored, identical failure messages, field errors, duplicate and closed emails, future birth date, sign-out then private pages, reset (outbox only, once, expiry, replay), password change across two sessions, profile save, close account.
- Overflow checked at 360, 768 and 1440 px on all four screens; screenshots reviewed at 1440 and 360 px.

## Problems met and fixed

- A `"use server"` file cannot export a constant; the shared `idle` form state moved to `src/modules/auth/formState.ts`. Found by the browser tests (every form failed on first run).
- Registration stopped at a blank name and hid other errors; it now reports all problems at once. Found by an integration test.
- The database requires both deactivation dates on a closed account; tests set them.
- A successful password change lost its in-form message (cookie renewal remounts the form); fixed with the redirect notice.
- The footer's "Email address" field matched the test label "Email"; tests use exact matches. Sign-out tests now wait for the redirect.
- Port 3100 was held by a process I did not start; Playwright now reads `E2E_PORT` and `E2E_REUSE`.
- One shop filter test failed once under parallel load and passed alone; not related to these changes.
- The unit failure and lint errors seen earlier came from two untracked files that are not part of this work; now excluded as decided above.

## Open items for the owner

- Decide whether the sign-in pages should hide the site header and footer, as the wireframe does.
- Staff screen for the Marketing & Loyalty Manager to edit the placement (not built).
- The Mail Outbox screen that reads reset links (not built).
- The remaining My Account sections.
- Run `/export` and add the redacted transcript to `logs/`.

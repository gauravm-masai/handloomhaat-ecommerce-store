# HandloomHaat | Staff sign-in implementation guide

Companion to HandloomHaat-Staff-Sign-In.html · All human internal users · PRD-02 J04–J08

## Prompt for Claude Code

> Read CLAUDE.md, product/PRD-02-Access-Management.md, the Staff Sign-In wireframe and this guide. Inspect the existing implementation first. Reuse the staff gate, forms, session and access modules. Identify gaps and implement the shared role-aware sign-in flow. State acceptance criteria, files and tests before coding. Preserve customer authentication. Run the checks, demonstrate results and stop at the project checkpoint. Do not stage, commit or push.

## 1. Audit existing surfaces

Inspect src/app/staff/page.tsx, src/app/staff/sign-in/page.tsx, src/app/staff/set-password/page.tsx, src/components/staff/Gate, src/components/staff/AuthForms, src/modules/staff-auth and src/modules/access. Follow engineering guidance, the brand guide and current decisions. Keep one implementation shared by human staff roles. Coordinate the Access Management and Catalog Management guides through this entry point.

## 2. Match the wireframe

Use the desktop split layout with a roughly 43% Soft Sage branding panel, approved horizontal logo, restrained woven detail, Antique Gold rules and Staff portal label. Centre the approximately 420 px form on Warm Ivory. Use the shield icon, Peacock heading, Madder Red submit button and Warm Taupe supporting text. Reuse the existing global tokens, Source Serif 4 and Inter. Keep the shopper header, registration, marketing and shopping controls off this screen.

Provide labeled staff email and password fields with username and current-password autocomplete, accessible show/hide password, keyboard submission, visible focus, pending state, error announcement and expandable help. Preserve the email after failure and clear the password. Never prefill credentials or ship the prototype’s demo footer, success shortcut, role selector or simulated lockout counter.

## 3. Resolve the landing page on the server

The inspected staff home and signed-in sign-in page redirect to /staff/access/staff. Replace unconditional access-management redirects across staff home, successful authentication and existing-session handling with a single shared resolver. Recheck permissions on destination pages and actions.

| Situation | Expected destination |
| --- | --- |
| Valid authorized internal return path | Resume that staff page. Restrict to safe same-origin staff routes and avoid sign-in loops. |
| Sole Access Administrator | /staff/access/staff |
| Catalog Manager with catalog access | /staff/catalog/products once implemented |
| Other human staff | Their first implemented, permitted workspace using the project’s navigation order |
| Multiple business roles | Show permitted navigation together. No role switching. Use the permitted return path or first available workspace. |
| No accessible workspace | Explain that access is unavailable, offer sign-out and administrator contact. Avoid a redirect loop. |
| Shopper, AI identity or Mail Outbox | Do not admit through the human staff gate. Keep the separate shopper and outbox flows intact. |

The first-permitted-workspace fallback is a proposed default. Respect any existing owner-approved landing policy. Do not make the Catalog Manager an Access Administrator to resolve routing.

## 4. Session and password rules

- Reuse StaffUser, StaffAccount, StaffSession and StaffVerification with separate staff and shopper cookies. Validate active status, session expiry and current permissions on the server. A shared email does not connect the two identities.
- Use generic sign-in failures. Persist failed attempts server-side. Pause sign-in for 15 minutes after 10 consecutive failures. Reset the failure count on success. Do not disclose whether an account exists.
- End staff sessions at 30 minutes idle or eight hours absolute. Show an expiry explanation. Sign-out revokes the session. Deactivation blocks the next request. Avoid caching protected content across users.
- Staff have no self-service reset. Explain how to request a single-use link from the Access Administrator. Only the simulated Mail Outbox receives it. Never show the link to the administrator. The administrator contacts the backend database engineer and has no application reset path.
- Cover valid, invalid, expired and consumed set-password links. Expire after 30 minutes and consume once. Validate confirmation, minimum eight characters and common-password rejection. Use the existing salted password hashing implementation. Require the current password for an ordinary signed-in password change. End other sessions after change. Keep secrets out of logs and screenshots.

## 5. Verify

Use isolated test identities. Check administrator and catalog landings, a permitted deep link, a denied return path, multiple roles, no roles, deactivation, shopper isolation, rejected AI and outbox sign-in, lockout boundaries, expiry, single-use links and sign-out. Confirm customer login and registration remain unchanged. Compare the desktop layout with the HTML at 1280 and 1440 px. Check keyboard-only navigation, password toggle and error focus.

Run npm run lint, npm run typecheck, relevant Vitest and Playwright suites and npm run build. Report evidence, gaps, changed files and a short demo path. Observe the CLAUDE.md checkpoint.

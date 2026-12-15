# HandloomHaat | Customer login and registration
15 December 2026 · Implementation guide for Claude Code

Use HandloomHaat-Login.html as an offline design and interaction reference for PRD-01 J01 and PRD-02 J09. Open the downloaded HTML in a browser. Choose Fill demo credentials, then Sign in. Registration and reset are local simulations. Use fictional data only. The offline file is not an authentication service. Never copy its account storage, demo credentials, recovery shortcut or session logic into the storefront.

## Connected implementation

Read the current CLAUDE.md, engineering decisions, customer authentication configuration, Prisma schema, PRDs 01–02 and brand and homepage guides. Reuse the existing customer authentication service. Keep staff routes, permissions and Mail Outbox separate. Confirm existing route names before adding pages. Deliver sign-in, guest return and sign-out first, then registration and recovery.

| Screen | Behaviour and checks |
|---|---|
| Sign in | Label email and password, support password managers and accessible show or hide. Allow Enter, prevent repeat submission, preserve email on failure and clear sensitive inputs when leaving. Generic failures must not disclose account existence. |
| Create account | Require full name, valid email, date of birth and matching passwords. Full name and confirmation are design choices. Reject future dates. Register by email only. Canonicalise email and enforce uniqueness transactionally, including deactivated accounts. Registration explicitly states when an existing email cannot be reused. Never preselect marketing, AI consent or membership. |
| Guest browsing | Allow search, listings, product details and public help. Require sign-in for bag, saved items, interactive AI, support tickets and private pages. Do not create guest carts or merge accounts. |
| Return after sign-in | Validate same-site destinations against supported routes. Preserve search filters, product and non-sensitive variant selections. Revalidate SKU, availability, membership and price. Require shopper confirmation for mutations. Do not retain private measurement data or photos in public URLs. Default to My Account for direct login. |
| Recovery | Return the same confirmation for unknown, inactive and active emails. Send eligible links only to the separate simulated Mail Outbox. Single-use links expire in 30 minutes. Consume atomically. Reject replay, invalidate old credentials and follow session revocation rules. Never expose a reset link in a public response. |
| Account settings | Reauthenticate with the current password for password changes and deletion. Revoke other sessions after password changes. Deny deactivation during active orders or unresolved returns and refunds. End sessions immediately after deactivation. |

Apply the current provider's server-side salted password hashing and common-password rejection with the PRD minimum of eight characters. Ten consecutive failed sign-ins pause access for 15 minutes. Enforce the 30-day customer session maximum and active customer status on each protected action. Sign-out must revoke the session, clear customer-specific state and remove temporary try-on references. Do not log credentials or recovery values. Use the existing platform's session and request protections. Keep mobile, Google and OTP sign-in deferred.

## Presentation and content ownership

Use the shared ivory, peacock, tobacco and madder tokens and existing fonts. At wide widths use a full-height editorial image at roughly 49% and a form no wider than 430px. At narrow widths switch to a shallow image strip and a single-column form. Retain visible labels, keyboard focus, status announcements, date validation, contrast and readable touch targets. Provide a form-only fallback if the approved visual is absent.

Marketing & Loyalty Manager owns published images, placement order, heading, labels, instructions, generic notices, validation and accessibility strings through approved Placement, MediaAsset and UiString records. Catalog Manager owns product facts. Artisan & Weaver Manager owns linked maker facts. Access Administrator grants permissions. Security behaviour remains under the authentication service. Managers cannot change user credentials, expose account existence through alternate messages or weaken the access policy.

Inventory each field, source, editor, edit and publish permission, read path and refresh test before implementation. Publish via the homepage revision and cache invalidation mechanism. Refresh open forms without clearing input, leaking private state or triggering form submission. Never expose unpublished content. Resolve the campaign visual through a published, guest-visible product reference. The offline sample uses Aruna Kanjeevaram Saree.

## Acceptance

- Test correct and incorrect sign-in, common passwords, mismatch, date validation, duplicate and deactivated emails, generic recovery responses and one-time expiry. Verify lockout and session expiry using a controlled clock.
- Sign out and verify browser Back cannot redisplay private state. Test password change across two sessions. Verify customer and staff boundaries and recovery delivery in the separate outbox.
- As a guest choose a sized product, request Add to bag, sign in and confirm the original selection. Verify fresh accounts do not inherit the demo bag, saved items, orders, points, addresses or measurements.
- Verify a published visual change in two open tabs, keyboard and mobile use, missing artwork, unavailable services and recovery after network failure. Run repository checks before release.

The preview starts signed out on each fresh load. It demonstrates local registration, generic sign-in errors, a basic common-password check, simulated reset, guest shopping and the linked account journey. It does not provide production session enforcement, actual email, secure identity verification, staff tooling or live database integration.

# HandloomHaat | Access Administrator build guide

Desktop · PRD-02 · Companion to HandloomHaat-Access-Management.html

## Paste this into Claude Code

> Implement the Access Administrator workspace in the existing HandloomHaat repository. Read CLAUDE.md, this guide and the companion HTML in brand/wireframes/internal/. Inspect the current implementation and follow the sources and sequence below. Begin with component 1. Before coding, state acceptance criteria, affected files, database impact and tests. Implement the component, run the checks, review the diff and report evidence in plain language. Follow the repository’s approval checkpoint before starting the next component. Do not stage, commit or push. Keep the storefront working and preserve existing data.

## Working agreement

Read product/PRD-02-Access-Management.md in full. It governs behavior. Consult PRD-03 through PRD-08 for action boundaries and PRD-09 for AI restrictions. Follow decisions.md, engineering/Architecture.md, engineering/Low-Level-Design.md, engineering/Coding-Practices.md and brand/HandloomHaat-Brand-Guide.md. Resolve material conflicts with the owner before changing scope.

Open the HTML locally. Use Staff accounts as the approved visual reference. Explore the name and ellipsis actions, both sidebar destinations and the profile menu. The file describes layout and interactions. Rebuild them with project components and real server data. Never ship its inline handlers, sample names, addresses, counts, placeholder IDs, demo credentials, state previews or in-memory authorization logic. Keep personal details from the mock out of the public repository.

The Access Administrator manages internal access only. Exclude shopper management, products, orders, support, refunds, reports, store settings, change-history screens and inbox contents. Display Customer and Mail Outbox as protected role definitions only. J09 customer deletion and J10 store settings belong to other workflows.

## 1. Staff sign-in, authorization and the internal shell

**Acceptance** — An authenticated Access Administrator reaches Staff accounts. Guests and shoppers cannot read staff data. Other staff cannot open access management. Existing customer routes retain their storefront layout.

- Inspect src/app/layout.tsx first. It includes storefront chrome. Separate shared fonts and global providers from the storefront header, footer and shopper-specific calls. Use route groups or the existing layout convention. Preserve customer URLs, metadata, cart and account behavior. Avoid a client-only hide/show check.
- Suggested routes are /staff/sign-in, /staff/set-password, /staff/access/staff, /staff/access/agents and /staff/access/roles. Follow any established routes first. Keep sign-in outside the protected layout. Give the administrator a profile menu with permissions and sign-out. Make the sole administrator’s access read-only.
- Inspect existing auth adapters, migrations and setup scripts before adding anything. Reuse StaffUser, StaffAccount, StaffSession and StaffVerification. Separate shopper and staff cookies, sign-in endpoints and data. The same email can exist in both realms. Validate account kind, active status, session expiry, action and record scope on the server for every page, read and mutation. Derive the actor from the staff session. Never trust client role claims.
- Use an idempotent setup command for the 12 PRD defaults and the sole administrator. Preserve existing credentials and assignments on repeat runs. Follow J04 for the strong random initial administrator password, stored only in the ignored environment file. Never expose secrets in command output, logs, screenshots or fixtures. Only the backend database engineer handles administrator recovery.
- Implement real staff sign-in and sign-out. Use generic failure messages. Pause sign-in for 15 minutes after 10 consecutive failures. Expire sessions after 30 minutes idle or 8 hours absolute. Sign-out invalidates the session. On expiry return to staff sign-in with a clear message. Show access denied without protected data for the wrong role. No staff self-service reset.
- Provide the staff set-password destination for an eligible recipient. Support valid, expired, used and invalid links. Enforce single use and 30-minute expiry, at least eight characters, common-password rejection, confirmation and salted hashes through the auth library. End other sessions on password change. Require the current password for an ordinary signed-in password change. Keep the administrator outside the link flow.

### Shared visual contract

Use the existing Next.js font setup, approved public/brand/handloomhaat-horizontal.png at its natural ratio and shared controls in src/components/ui/. Define colors only through src/app/globals.css and existing Tailwind tokens.

| Element | Desktop treatment |
| --- | --- |
| Sidebar | Approximately 252 px, Soft Sage, logo, Antique Gold hairline, Access management label. Staff accounts, AI agents, Roles & permissions in that order. Ivory selected row with Madder Red text and left rule. |
| Header | Approximately 76 px, breadcrumb on the left, signed-in initials, name, role and profile control on the right. |
| Main area | Warm Ivory, generous 32–48 px inset, Peacock heading, Madder Red primary action. Use Warm Taupe for metadata. |
| Typography | Source Serif 4 at 600 for headings. Inter 400, 500 and 600 for labels, tables and controls. Use rem and the guide’s spacing scale. |
| Tables and dialogs | 12 px panel corners, 6 px controls, restrained borders, sage column header, shadows only for floating surfaces. Preserve the approved subtle woven sidebar detail using brand tokens. |

Use semantic tables, visible keyboard focus, named icon buttons, aria-current and aria-sort. Give status a readable label. Label fields independently of placeholders. Trap focus in dialogs, support Escape, restore focus and announce validation and save results. Test keyboard use, long role names, zoom and contrast. Desktop is the agreed scope.

## 2. Staff directory and account lifecycle | J01, J04, J08, J09

**Acceptance** — A staff account survives reload, a duplicate opens its existing record, and deactivation denies the next action in an already-open session.

1. Query human internal accounts with stable sorting, search by name, email or identifier, role and status filters, an unassigned option, and pagination. Start with six rows per page as in the mock. Preserve filters on return, reset the page when filters change and handle empty pages after edits. Use the real stable identifier. StaffUser.id is a UUID, so never derive ST-001 style identifiers from the row index.
2. Show name, email, staff ID, all assigned roles and status. Open details from the name or a named row action. Show assigned roles separately from effective access. The administrator entry explains the protected state. Do not offer self-disable, privilege changes or reset.
3. Create with trimmed name and normalized lowercase staff email. Enforce uniqueness in the staff realm including inactive accounts. Handle concurrent duplicates with a link to the existing staff record. Start with no business grants. Deliver one single-use set-password message through the simulated Mail Outbox. Never show the link or password to the administrator. Distinguish delivery failure from account creation failure and allow a safe retry.
4. Edit name and email without changing role assignments. Invalidate obsolete invitation links on email change. Confirm an administrator-triggered set-password message for eligible staff. Do not give the administrator inbox access.
5. Confirm deactivation with the person’s identity and effect on sessions. Revoke sessions and block sign-in. Keep roles and historical records. Reactivate with current grants only. Never offer staff deletion. A linked artisan login must point to its existing StaffUser.weaverId profile. Do not create a second maker or expose unrelated profiles.

## 3. Roles and permissions | J02, J03, J04, J05

**Acceptance** — All 12 defaults can be inspected. A custom editor can view and edit the catalog without publishing. Removing edit affects every assignee on their next action unless another role still grants it.

- Reuse Role, Permission, RolePermission and StaffRole. Identify defaults by stable code and isSystem. Use retiredAt for retirement. Inspect schema gaps before proposing an additive migration. Do not reset the database or regenerate catalog data.
- Build the permission catalog from the PRDs and existing server checks. Each permission needs a stable code, readable action, resource and enforced scope. Keep scope with each grant. An own-record edit grant plus a global read grant must never become global edit access. Do not infer edit, publish or approval from view.
- List the 12 defaults from PRD-02 section 2 plus custom and retired roles. Search by role or permission and filter by type. Inspect allowed actions, applicable record scope and assigned staff. Treat system definitions as read-only in this UI, matching the prototype. Only custom roles expose editing and retirement.
- Create a uniquely named custom role with zero grants. Reject blank and duplicate normalized names. Group eligible actions by area and show scope before selection. Exclude administrator, shopper, AI-only and Mail Outbox privileges. Keep human-only decisions subject to the relevant business PRD. Validate the submitted permission IDs on the server.
- Show affected staff before saving a permission change. On retirement show every affected account including inactive staff. Require an eligible replacement or explicit removal. Deduplicate existing assignments. Apply the changes and retirement atomically. Reject subsequent assignments to retired roles, including stale submissions. If the affected list changes before confirmation, refresh and request a new decision.

## 4. Assignment and effective access | J03–J05

**Acceptance** — One employee can hold Catalog Manager and Marketing & Loyalty Manager together. Removing a role revokes only grants that no remaining role supplies.

- In staff details open Manage roles. Display eligible human roles and active custom roles. Preview the resulting actions, scope and every granting role as selections change. Preserve the original selection on cancel. Clearly warn before removing the final role. Keep the account and history.
- Block assigning administration to a business user or business access to the administrator, including through custom roles or edits. Enforce the single administrator invariant under concurrent writes. Neither Mail Outbox nor AI identities can be converted into human accounts. Explain protected actions without returning unrelated data.
- Use one shared server authorization policy for the preview and real operations. Resolve current grants on the next action, including existing sessions. Refresh related lists and details after saving. Never rely on a stale browser cache for authorization.

## 5. AI agents and audit evidence | J06, J07

**Acceptance** — Both AI roles are inspectable. Neither can sign in as human staff, assign access or approve a refund.

- Provide read-only details for AI Customer Support Agent and AI Finance Agent. Show permitted actions, scope, prohibited decisions and the human handoff. Support can request a refund and start packing and shipping for ready customised orders. Finance AI can prepare refund requests. Only a Human Finance Manager processes refunds. Critical cases go to human support. Exclude agent editing, conversations and operational controls.
- Record account status, role assignment and permission changes in AuditLog with actor, timestamp, target and previous/new values. Preserve separate human and agent attribution where applicable. Keep audit entries append-only. Exclude secrets, tokens and unnecessary personal data. Write changes and audit entries in the same transaction. Rejected actions leave business records unchanged. Do not build an audit viewer.

## Verification and handoff

For every component cover loading, no results, invalid input, duplicate submission, server failure, expired sessions and successful refresh where applicable. Keep form input on recoverable failures. Disable repeat submissions while pending. Use isolated fictional test data.

| Test level | Evidence to collect |
| --- | --- |
| Vitest unit | Grant union with provenance, scope preservation, protected identities, empty roles, name normalization and expiry boundaries. |
| Integration | Staff/shopper separation with identical email, duplicate creation, single-use links, session revocation, restricted direct actions, audit rollback, concurrent role changes and retirement. |
| Playwright | Sign in, create and edit staff, assign two roles, remove one then both, deactivate and reactivate, inspect agents, create/edit/retire a custom role and sign out. Verify persisted values after reload. |
| Regression | Compare desktop screenshots at 1280 and 1440 px with the HTML. Check the customer header, login, cart and account pages. Confirm protected pages never show storefront chrome. |

Run the relevant suites against the configured test environment. Follow repository environment instructions and confirm the test database before any test writes.

~~~sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
~~~

Report touched files, migration and setup commands if any, actual test results, screenshots, unresolved dependencies and a short demo walkthrough. Distinguish verified behavior from future business-module integrations. Explain one server action and its database effect in plain language. Review the diff, remind the owner to export the redacted session and wait at the project checkpoint.

# HandloomHaat | Error & Exception States

Desktop implementation guide for Claude Code · Review draft

## Assignment

After approval, open HandloomHaat-Error-Exception-States.html. Use Review state to inspect all eleven examples. Read CLAUDE.md, engineering conventions, the brand guide, PRD-01 J18 and stories 90, 94, 104–108, PRD-09, and the relevant checkout, account, product and AI guides. Inventory existing not-found handlers, error boundaries, session middleware, payment and quota services before editing. Reuse the current routes and components. Keep existing documents intact. Exclude Notification Centre. Leave standalone FAQ and Terms pages for separate approval.

The HTML is an offline demonstration. Remove the reviewer bar, fixtures, fake sign-in, fixed amounts, simulated delays and automatic success paths. Embed each state where it occurs. Do not ship an error gallery. Use the established payment simulator and authoritative service outcomes.

## Design and interaction

Use the existing header, typography and spacing. Pair short recovery copy with the geometric textile motif on full-page errors. Keep the motif decorative and local so a failed media service cannot break recovery. Use a primary action and a safe alternative. For feature failures replace only the affected panel. Keep unaffected controls working. Use real navigation, labelled controls, keyboard focus, status announcements, and accessible busy states. Preserve the original page title for inline errors. Move focus to the heading on page changes. Disable only pending actions, cancel obsolete responses, handle repeat failure and restore controls on timeout.

| Review state | Trigger and required behaviour |
|---|---|
| 404 | Unknown public URL. Return the correct missing-page response and offer collection and public Help. Do not echo raw paths or disclose private record existence. |
| 500 | Unexpected rendering or service failure. Prefer the nearest route error boundary with a safe read retry. Provide an independent minimal fallback if the layout fails. Never replay a write or expose exceptions. |
| Session expired | Remove private content and cancel pending private work. Clear temporary AI data, photos, history and user caches. Use the existing sign-in flow and a validated internal return path. Recheck ownership after sign-in. Never resume payment automatically. Guest browsing remains available. |
| Payment failed | Only after confirmed failure, retain the bag, order configuration and eligible choices. Recalculate availability, offers, points and totals. Get approval for changes. Allow simulated UPI, card or net banking. No COD. No reward debit on failure. |
| Status pending | For timeouts and unknown outcomes, show status lookup only. Reconcile the original attempt. If still unknown, keep retry blocked and offer authenticated support. Verified failure enables retry. Verified success opens the original confirmation. |
| Product unavailable | A published, visible item with unavailable stock can show approved details and available alternatives. Disable invalid purchases server-side and in the UI. Offer another available variant where supported. No restock alert. |
| Discontinued | For an approved public retirement notice, show a generic message and eligible alternatives. For private or unpublished records use the ordinary missing-page response. Block purchase from stale carts, wishlists and direct requests. |
| AI unavailable | Show “AI is not available right now” in the affected feature. Failed attempts cost no allowance. Permit explicit retry where safe. Keep manual product browsing, text search and ordinary shopping available. |
| Shared AI limit | Enforce 20 successful requests per active customer per Asia/Kolkata day across support chat, stylist, image search and explicit AI colour renders per GOV-02. Show the next reset. Preserve manual alternatives and signed-in support escalation. |
| Try-on limit | Separate five successful previews per day. Keep the fifth result accessible for the current authorised session. Refuse the sixth before provider access. Show midnight IST reset and continue to the product. |
| Maintenance | Use a lightweight 503 response independent of database and AI services. Supply Retry-After only when a reliable interval exists. Suppress broken links. Allow availability checks without replaying checkout. Never promise an unverified reopening time. |

## Integrity and recovery

- Bind order and payment attempts to the authenticated owner. Reuse the checkout intent, deduplicate concurrent submissions and reconcile on reload. Commit paid order, benefit debits, cart updates and fulfilment event atomically. Produce one order ID, invoice and fulfilment request. Reopening confirmation is read-only.
- Keep quotas and consent authoritative on the server. Reject exhausted requests before submission. Reserve atomically, deduplicate retries, release failed reservations and discard stale results after logout. Never restore an uploaded image after session expiry.
- Record sanitised error classes and opaque correlation IDs through existing observability. Exclude photos, prompts, addresses, credentials, payment data and private record details. Public help is readable by guests. Account-specific support requires login.
- Use current catalogue and policy data for dynamic facts. Keep essential fallback strings and artwork available if content delivery fails.

## Acceptance and handoff

1. Trigger all eleven states through real route or service test fixtures. Verify the intended status codes, keyboard access, accessible announcements, fallback links and repeated-failure paths.
2. Test failed then successful payment, unknown then pending, unknown then failed, unknown then paid, double click, reload, two tabs and another account. Verify exact order, rewards, invoice and fulfilment counts.
3. Withdraw an item during checkout. Verify totals, purchase blocking and visibility filtering. Expire a session during a private request and sign in as another customer. Verify no leaked records or media.
4. Test AI requests 20/21 and try-ons 5/6, failed calls, concurrent retries and midnight IST. Verify unaffected features stay usable.
5. Run repository checks and desktop browser tests. Report changed files, commands, test results and gaps. Stop for review before the next page.

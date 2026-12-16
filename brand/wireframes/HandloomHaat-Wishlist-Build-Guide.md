# HandloomHaat | Wishlist
Desktop implementation guide for Claude Code · Awaiting design approval

## Scope

Implement the approved wishlist journey only. Read CLAUDE.md, the brand guide, PRD-01 stories 70, 83–88 and 90–94, PRD-09 and the existing account, PLP, PDP, stylist, login and cart guides. Open HandloomHaat-Wishlist.html. Follow repository architecture, coding conventions and test commands. Inspect existing routes and services before adding anything. Keep existing documents intact. Wishlist sharing (95) and restock alerts (49) are deferred.

## Customer journey

1. Reuse the site header, heart icon, bag count, account navigation and sign-in flow. Connect hearts on product cards, details, recommendations and stylist results to the same private list. Provide a stable destination linked from My Account. The demo collection and bag only illustrate transitions. Integrate with the real pages.
2. For a guest heart action, request sign-in before reading or writing wishlist data. Carry only a validated internal return destination and public product reference. After login restore that product, show current saved status and allow an explicit save or removal. Never blindly toggle on redirect. Cancel returns without changes.
3. Match the desktop four-column layout, ivory background, teal controls, serif heading and 4:5 imagery. Render live product name, weave, origin, fabric, colour, selected size where known, current price, availability and accessible saved status. Use existing image variants and currency formatting. Default to recently saved. Derive category counts from the customer's list. Support price sorting in both directions. Keep filters and scroll position through quick view. If the active category disappears, return to All.
4. Save once and synchronise icons and counts across screens. Remove only the selected entry. Provide Undo that restores its configuration and ordering after the server accepts it. Show an empty state linking to shopping when the last item leaves. Distinguish loading and read failure from an empty list. Preserve unrelated records on errors.
5. Quick view provides product details and a route to the full PDP. Collect required variant, size, colour, stitching and measurement choices using existing selectors before a bag move. Show live fees and total. Route complex configuration through the existing studio with the original entry reference intact. Never silently default a required choice.
6. If temporarily out of stock, keep the saved item removable and disable purchase. Recheck access, availability and current price at confirmation. For a price change show the revised price and obtain confirmation. For unpublished or restricted items reveal no inaccessible details and offer safe removal where applicable.
7. On success announce the move and offer View bag or View wishlist. In the cart provide the reverse action on the chosen line. Keep distinct configurations separate, including different measurements of the same SKU. If the destination already holds an equivalent item, follow existing merge rules and show the resulting quantity. Never silently discard quantity or options.

## Data and transfer contract

- Persist the wishlist per active signed-in customer across sessions. Resolve identity from authenticated server context. Authorise every read, mutation and referenced line against ownership. Scope caches accordingly and clear private client state on logout, expiry and account change. Never expose another customer's list through a URL, response, count or error. No public share links.
- Use the existing product, variant and configuration identifiers. Save only authorised purchase configuration references. Exclude stylist transcripts, uploaded photos, generated previews and temporary AI references. AI recommendations pass through normal product eligibility and explicit customer actions.
- Implement both move directions as one server operation. Re-read and validate the source and destination. Accept the destination before removing the exact source line in the same transaction. Roll back both on failure. Use idempotency and concurrency checks for duplicate submissions. For uncertain responses reconcile from the server before retrying. Disable repeat actions while pending and re-enable on recoverable failure.
- Return authoritative counts and changed lines. Invalidate affected account, storefront and bag views. No hardcoded products, prices, stock flags or account state. Respect manager-controlled catalogue changes immediately.
- Use keyboard-accessible controls, labelled hearts with pressed state, focus return, accessible status messages and inline errors. After removal move focus to the next item or empty-state action.

## Review and acceptance

The offline prototype uses nine catalogue products, one simulated account, one bag line and a simulated unavailable shawl. The footer resets fixtures. It models simple size selection and a single entry per product. Production must support configured cart lines and real authentication. Do not ship the demo controls.

| Scenario | Expected result |
|---|---|
| Guest selects the first heart | Sign-in returns to Gulab Chanderi. Saving once updates the heart and count. |
| Existing saved product after sign-in | Show saved state without automatic removal. |
| Remove and undo while sorted | Only the targeted entry changes. All other entries retain options. |
| Move Haldi kurta without size, then with M | First attempt stays in wishlist. Second moves one item. Move back retains M. |
| Transfer fails in either direction | Source and destination remain unchanged. Error is actionable. |
| Empty wishlist and unavailable product | Shopping link works. Unavailable item can be removed but cannot move to bag. |
| Concurrent retries, price change, stale availability | No loss, duplicate transfer or unconfirmed price change. |
| Two customers, sign-out, reload, expired session | Only the owner can read or mutate persisted entries. No stale private state. |

Run repository checks, transaction and ownership tests and desktop browser journeys. Report changed files, test results, unresolved dependencies and differences from the wireframe. Stop for review before beginning another page.

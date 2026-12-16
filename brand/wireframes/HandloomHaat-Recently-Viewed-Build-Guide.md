# HandloomHaat | Recently Viewed Products

Desktop implementation instructions for Claude Code · Awaiting approval

## Scope and references

Implement the approved Recently Viewed experience only. Read CLAUDE.md, the brand guide, PRD-01 J05 story 33, story 83, PRD-09 session isolation rules and the PLP, PDP, Advanced Search and Wishlist build guides. Open HandloomHaat-Recently-Viewed.html in a browser. Inspect the existing storefront routes, session lifecycle, product cards and catalogue access rules first. Reuse the existing stack. Leave project documentation intact.

The PRD requires two opened products to appear during the visit. This design additionally proposes newest-first ordering, deduplication, category filters, removal, undo and confirmed clearing. No cross-visit browsing profile is needed.

## Integration

1. Offer Recently viewed to guests and signed-in customers through storefront navigation. Show a compact strip of the latest items on listing and search surfaces with a link to the complete list. Use one history source for both. Reuse the actual site header and PDP. The prototype's shop, sign-in and wishlist panels are only navigation examples.
2. Record a product after its authorised details successfully render in quick view or on the PDP. Include openings from search, the stylist, wishlist and other discovery surfaces. Ignore impressions, hovering, prefetching, rerenders and failed or blocked requests. Do not let untrusted URLs insert arbitrary records.
3. Use a single ordered list of stable product IDs for this visit. For an open, remove the existing occurrence and prepend the ID. Keep unrelated entries in order. Opening another colour of the same product moves that product to the top. Never duplicate the item when navigating from quick view to the PDP.
4. Hydrate the IDs through the current authorised catalogue. Restore visit order after fetching. Apply publication, access, region and membership rules before returning any names, images or counts. Drop inaccessible products. Never expose stale private content. Keep temporarily unavailable public items clearly labelled and follow normal PDP purchase rules. A transient catalogue error should offer retry without deleting history.
5. Match the ivory background, teal controls, serif heading, four-column desktop grid and 4:5 imagery. Use live product details, current price and existing card conventions. Category counts reflect eligible entries. Preserve the filter and scroll position after closing details. Fall back to All when a category becomes empty.
6. The cross removes one history entry. Offer Undo at its original position, without duplicates if reopened. The heart acts solely on the wishlist. Require sign-in for wishlist actions, return to the intended public product and show its current saved status before confirmation. Use the existing wishlist service. Never infer a save from a view.
7. Clear viewing history requires confirmation showing the entire list count even under a filter. Cancel leaves every entry unchanged. Confirm clears all visit entries, pending undo state and visible strips. Do not change wishlist, bag or orders. Show the empty state with a link to shop. The next deliberate product open starts the list again.
8. Provide accessible control names that distinguish removal from unsaving. Support keyboard navigation, Escape, dialog focus restoration, visible focus and live feedback. On removal move focus to the next available item or empty-state action.

## Visit and privacy

Use the application's active storefront visit boundary. Preserve the list through navigation and refresh during that visit. If no visit mechanism exists, use a tab-scoped session store for IDs only, bound to the current session lifecycle, with an in-memory fallback. Avoid durable browser storage, customer profile fields and shared caches. Never store searches, photos, AI conversations, measurements or identity details in history.

Clear on logout, account switch, expiry and visit end. The proposed sign-in flow starts fresh and reopens only the requested product. Revalidate the session before restoring a page from browser history. Ignore pending responses from a cleared or previous session. Enforce eligibility server-side regardless of browser state.

## Review and verification

The offline file uses nine sample products. The default view simulates eight opened products and two saved pieces. Reload restores the demo. Footer controls and seeded data must be removed from production.

| Check | Expected result |
|---|---|
| Start empty, browse A, B, then A again | A then B, exactly once each, in page and strip |
| Navigate, refresh, use browser Back within visit | Correct list, no new impression-only events |
| Filter and remove a saved product, then undo | Original order restored and wishlist unchanged |
| Clear under a filter, cancel, then confirm | Cancel changes nothing. Confirm empties every category only in history |
| Guest selects heart | Sign-in returns to that product. Only explicit save updates wishlist |
| Price changes, item withdrawn, transient fetch error | Current price, no restricted details, safe retry |
| Switch accounts, expire session or clear during fetch | No previous entries or delayed repopulation |

Run ordering and lifecycle unit tests, integration tests and desktop keyboard/browser checks. Report changed files, test evidence and gaps. Stop for review before starting any other page.

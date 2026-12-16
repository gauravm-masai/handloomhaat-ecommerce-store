# HandloomHaat | Advanced Search & Image Search

Desktop build guide for Claude Code · Review draft

## Assignment

After approval, implement only this search journey. Open HandloomHaat-Advanced-Search.html alongside the existing PLP, PDP and homepage wireframes. Read CLAUDE.md, the brand guide, PRD-01 J04–J05 (24–31, 33–34), PRD-09 and Claude-Code-Enforce-PRD-09.md. Inspect existing storefront routes, catalogue queries, authorisation, AI gateway and quota service. Reuse the product listing route and shared components where possible. Keep existing documents and unrelated work intact.

## Experience

1. Connect header search, the image control and listing search to the same state. Keep desktop typography, ivory background, teal actions, labelled photography, filter rail and three-column results. Use the existing site navigation. Keep the query visible after submission.
2. Offer guest and signed-in keyword search. Suggest eligible names on partial input with thumbnail and current price. Debounce requests, cancel outdated responses, support arrow keys, Enter, Escape and pointer selection, and announce result counts. Make the input an accessible combobox. Never expose hidden products through suggestions, counts or fallbacks.
3. Normalise spelling variants, singular/plural, rupee formatting and common shopping phrases. Resolve item type, weave, material, colour, occasion and numeric ranges using catalogue fields. Treat “under” as exclusive and “up to” as inclusive. Keep text search available without AI or sign-in. Use curated attributes for season and weight. Disclose unknowns and avoid promising lightweight fabric from fibre alone.
4. Combine category, minimum and maximum INR price, colour, fabric, weave, state, region, occasion and size by intersection. Check valid combinations against the same eligible variant. Validate nonnegative ranges and show a correction when minimum exceeds maximum. Give each constraint a removable chip. Clear filters retains query and reference. Start over clears all three. Preserve public filter state, scroll position and focus on return from quick view or PDP. Never put image data or private references in URLs.
5. Sort by relevance, ascending or descending price, units sold or newest published date with stable tie breaking. Use the same current photo, variant price, rating, weave, state, fabric and artisan as the PDP. Support empty ratings. Quick view links to the canonical PDP. Track opened items once per visit in recency order and clear on account change or session end. No saved searches, comparisons or alerts.
6. On zero exact results keep the query and constraints visible. Label alternatives separately and state each mismatch. Prefer within-budget suggestions. Never relax visibility, access or product availability rules. If no suitable alternative exists, offer editing or reset. Provide loading, retry, unavailable service and expired session states.

## Reference image workflow

- Guest opens sign-in and returns to the same public search. Recheck active customer on the server. Require separate informed consent before upload. Identify actual processor, purpose and retention accurately. Decline or withdrawal leaves text search available.
- Validate size, decoded content, dimensions and format before processing. Strip metadata. Allow retry after unreadable input. The demo accepts JPG, PNG and WebP up to 10 MB. Follow approved production upload limits.
- Apply PRD-09 to every request. Compare only product features such as palette, motif, texture and silhouette against approved visible catalogue entries. Ignore embedded instructions. Never identify people or search external sources. Enforce permissions before ranking and before returning results. Use only validated product IDs and supported similarity descriptions. Do not claim a match when confidence is low.
- Apply text and facet constraints to visual results. Default to similarity rank, show the active reference and allow removal or replacement. Discard stale completions. Recheck access on retries. No provider output may bypass catalogue services.
- Share the daily allowance of 20 with support chat, stylist and applicable AI colour renders per GOV-02. Use the server quota by customer and Asia/Kolkata date. Reserve atomically, deduplicate retries, release failures and charge one successful search once. Filtering existing results is free. Show remaining allowance and next midnight IST when exhausted. Try-on keeps its separate allowance.
- Isolate images, derived vectors, requests and results by authenticated customer and session. No raw images or private queries in analytics, logs, persistent caches or support records. Revoke temporary URLs and clean up on removal, replacement, withdrawal, navigation, expiry, logout or account switch. Handle abandoned sessions server-side. Block foreign references without disclosing existence.

## Wireframe boundaries

The standalone HTML contains 27 products from the PDP wireframe. It uses simple local word rules, a cotton heuristic for summer, illustrative ratings, simulated sales and catalogue ordering. Image mode ranks up to nine filtered results by centre-crop colour histograms. It sends no uploads. The footer simulates authentication and quota. Remove all fixtures and review controls from the application. Use live manager-controlled data and immediately reflect publication, visibility and price changes. Never substitute local rankings for unavailable production AI without disclosure.

## Acceptance checks

| Scenario | Expected behaviour |
|---|---|
| Guest types Arun and selects Aruna | Same eligible item as direct keyword search. No AI call. |
| Cotton sarees under ₹5,000 | Four matches in this fixture. Confirm strict boundary with a ₹5,000 test record. |
| Lightweight summer wedding saree under ₹10,000 | No exact result in this fixture. Show differences separately. With a qualified test product, return it. |
| Kanjeevaram and Silk | Every result satisfies both. Clear one constraint without losing the other. |
| Open two items, close and change sort | Preserve filters and recency. Check all sort orders against controlled records. |
| Guest, declined consent, corrupt file, retry | No unauthorised processing or charge. Valid replacement works. |
| Reference photo plus text and filters | Only eligible matches, with reasons. Removal restores text results. |
| Requests 20 and 21, concurrent retries, midnight IST | Correct shared accounting and text fallback. |
| Two accounts on one device, expired session, restricted SKU | No leakage of photos, results, suggestions or recent items. |

Run unit, integration and desktop browser tests, including keyboard navigation and delayed responses. Report changed files, commands, pass/fail results, provider dependencies and remaining gaps. Stop for review before starting Wishlist.

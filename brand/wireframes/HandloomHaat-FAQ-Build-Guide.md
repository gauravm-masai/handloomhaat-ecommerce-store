# HandloomHaat | Frequently Asked Questions

Desktop implementation guide for Claude Code · Design awaiting approval

## Assignment

Build the standalone public FAQ after approval. Open HandloomHaat-FAQ.html. Read CLAUDE.md, the brand guide, PRD-01, PRD-05, PRD-06, PRD-09, and the Aftercare and Stories/Heritage/Lookbook guides. Inspect the current storefront routes, shared header and footer, content resolver and publishing mechanism. Preserve existing documentation. Keep Terms and Conditions for separate review. Notification Centre is excluded.

## Routing and content

- Prefer the existing FAQ destination if configured, otherwise add /help/faq. Keep /help as the existing Customer Support page and /help/returns as the returns policy. Link the standalone FAQ from footer, help, and relevant information pages. Use the established storefront shell, page metadata, canonical URL and breadcrumb.
- Deliver a static public reading experience. Render the approved text into HTML at build or publish time. Basic reading and individual disclosure must work without JavaScript. Search and filtering are local enhancements. Never call an AI service, request sign-in, consume quota or load account, order or ticket records to display the FAQ.
- Inspect src/app/(store)/help/page.tsx and data/content/strings.json. Reuse after.faq.ship, cancel, return, refund and human question/answer pairs from the same content source used by Help. Preserve their existing keys. Keep a single approved answer per topic across both pages. Use existing content permissions and publishing controls. Revalidate both surfaces on publication. Never give public visitors edit access.
- Treat the wireframe's 30 entries as draft copy. Map the additional entries to stable IDs with topic, display order, question, plain-text answer, search aliases and publication status through the existing content mechanism. Use approved policy values and eligibility rules. Keep customer-specific statuses and balances out of static content. Resolve conflicts with the product owner before publication.
- Recheck seven calendar days after delivery, made-to-order exceptions, cancellation cut-off, original payment and gift coupon refunds, free delivery and gift wrapping, 25% colour surcharge and 15 additional days. Verify payment methods, current feature availability, AI allowances, provider settings and consent wording before release. Do not invent delivery dates, refund timelines or support SLAs.

## Layout and behaviour

1. Follow the existing ivory, teal and copper palette and typography. Use the woven motif as decoration. Centre the title, labelled search field and three popular searches. Below, place topic counts on the left and expandable questions on the right. Finish with a support call to action and the standard footer.
2. Present eight topics covering products and craft, customisation, orders and payments, delivery and gifting, returns and refunds, account and rewards, AI and photo privacy, and customer support. Default to All questions. Recalculate visible counts from published entries.
3. Match all meaningful words across questions, answers, topics and aliases. Ignore case and punctuation. Support colour/color, COD, tracking and cancellation variants. A new query searches across topics. Topic selection narrows current results. Clear or reset restores the full list. Popular search buttons open the intended question by ID even if the editorial order changes.
4. Use native details and summary or equivalent accessible disclosures. Allow multiple answers open. Expand all and Collapse all apply only to displayed results. For no matches, offer shorter examples and a one-click reset. Avoid exposing raw input as HTML. Never put potentially sensitive search terms into logs, external analytics or URLs.
5. Replace the offline support dialog with a real link to /help. Keep public help available to guests. Require authentication for chat, private order details and ticket submission. After sign-in return to the intended help action. Preserve direct ticket creation when chat quota is exhausted.
6. Support keyboard-only navigation, visible focus, accessible result announcements, text zoom and readable answer widths. Keep published answers accessible during client-side failures. Avoid an empty page when optional decorative assets fail.

## Acceptance checks

| Journey | Expected result |
|---|---|
| Guest and signed-in shopper | Identical public answers, no private data requests from the FAQ |
| Track my order, Return window, Custom colour | Each opens the intended answer |
| Search gift coupon, COD, color, or an unknown phrase | Relevant answers or a clear reset action |
| Filter results and expand all | Counts match displayed rows. Other topics remain unaffected |
| Disable JavaScript | Questions and answers are still readable through native disclosures |
| Publish a shared policy change | Help and FAQ agree. No stale duplicate answer |
| Open Support as guest or with exhausted chat quota | Private actions require sign-in. Eligible customers can still raise tickets |

Run the repository checks and desktop browser tests. Report routes, changed files, content keys, test results and policy questions. Stop for review before Terms and Conditions.

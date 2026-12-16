# HandloomHaat | Terms and Conditions

Claude Code desktop implementation guide · Review draft · 16 December 2026

## Scope

After design approval, implement the standalone public Terms and Conditions page. Open HandloomHaat-Terms-and-Conditions.html. Inspect CLAUDE.md, existing routing, brand guide, content publishing conventions, PRD-01, PRD-05, PRD-06, PRD-09 and the FAQ, checkout, aftercare and information page guides. Preserve existing documents and unrelated work. Do not add a Notification Centre or new checkout gates.

Design approval and approval to publish legal copy are separate. The HTML is a proposed customer-facing draft for a simulated Indian storefront. Keep it in a review environment until the business approves the content and verifies the operating model. Never use the draft date as the effective date.

## Integration

1. Reuse the established Terms URL if one exists. Otherwise prefer /terms. Use the normal public storefront layout, canonical URL, breadcrumb and metadata. Link from footer, FAQ, support, relevant product policies and checkout without losing order configuration. Preserve existing /help and /help/returns routes.
2. Render one approved public content version to static HTML. Support reading, fragment links and printing without an account, AI, private queries or client-side data fetching. Use the existing content system and permissions. Republish and invalidate the page when an authorised revision takes effect. Never expose draft records through public metadata, search or caching.
3. Use stable section IDs from the HTML and derive contents navigation from the same headings. Keep IDs stable when wording changes. Preserve the 14 sections, quick links, warm ivory canvas, teal headings, woven motif and support block. Use the full site header in production. Wire approved FAQ, returns, privacy, AI privacy and support destinations after verifying routes. No dead links.
4. Keep the contents rail usable at short desktop heights, with keyboard focus visible. Highlight the current section progressively. Preserve normal browser back navigation. Allow anchor links to clear sticky headers. Test text zoom, long addresses and links. Print all clauses, version, date and contact details without controls or clipped text. Browser printing should work even if the script is unavailable.
5. Use the approved revision identifier, publication and effective dates. Keep prior versions accessible to authorised staff. Associate an order with the applicable terms revision using existing order snapshots where supported. Report any required schema or consent workflow changes separately before introducing them. Never infer purchase consent, marketing permission or AI/photo permission from reading this page.

## Publication checklist

- Confirm which entity operates the store, who sells the goods, customer scope and supported territories. Validate the legal name, principal and branch addresses, customer-care phone and email, grievance officer name, designation and public contact channels. Keep the public grievance channel available without authentication. Require authentication before providing private order data.
- Obtain qualified review for the applicable Indian consumer and e-commerce rules, including seller disclosures, complaint handling and deadlines, remedies, refund processing, cancellations and affirmative order consent. For review, see the [Department of Consumer Affairs, Consumer Protection (E-Commerce) Rules, 2020](https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf), especially rules 4–7. Check applicable amendments and business model before launch. Never invent contact details, jurisdiction, liability waivers or legal deadlines.
- Reconcile live terms with the checkout, product pages, FAQ and returns policy. Check custom colour surcharge of 25% and 15 additional days, complimentary delivery and gift wrap, payment methods, cancellation before packing, made-to-order restrictions, seven calendar days after delivery, same-product exchange and refund destinations. Verify treatment of delivery problems, nonconforming goods and mandatory remedies. Do not describe store policy as a waiver of consumer rights.
- Recheck AI limits and the actual provider, processing settings, retention and consent flows against PRD-09. Keep third-party handling distinct from application retention. Verify applicable privacy notices. Never promise deletion or provider behaviour that the deployed configuration cannot support.
- Keep simulation notices for the assignment. Block live publication if placeholder fields, draft dates, unsupported claims or unapproved terms remain. Do not replace an existing published version with an incomplete one.

## Verification and handoff

Test direct public access in signed-out and signed-in sessions, all section anchors, refresh on a deep link, back navigation, keyboard navigation, JavaScript disabled and print preview. Check draft isolation, revision changes, consistency with current checkout and aftercare, and preservation of cart state. Confirm no account records or tokens appear in HTML or caches. Report changed files, routes, checks, unresolved policy questions and publication blockers. Stop for review.

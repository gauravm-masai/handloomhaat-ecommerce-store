# HandloomHaat | Virtual Try-On
Desktop implementation guide for Claude Code · Design awaiting approval

## Task

After design approval, implement only the Virtual Try-On journey in the existing storefront. Open HandloomHaat-Virtual-Try-On.html beside the PDP and Customisation Studio wireframes. Read CLAUDE.md, the brand guide, product/PRD-01-Customer-Experience.md J12 (73–77 and 79–82), product/PRD-09-AI-Governance-Guardrails-Data-Privacy.md and product/Claude-Code-Enforce-PRD-09.md. Follow the existing architecture, authentication, media, quota, pricing and cart patterns. Keep existing documents intact. Flag unresolved conflicts before changing affected behaviour.

## Desktop experience

1. Enter from an eligible product or configured colour. Keep the return link, variant and selected options through sign-in. Resolve eligibility, availability, options, approved garment image and prices from current server data. Respect try_on_allowed, custom_colour_allowed and membership restrictions. Never enable disabled records to populate the page.
2. Reuse the storefront header, navigation and bag. Match the ivory canvas, teal type, serif headings and warm accents. Put the garment, labelled thumbnails and product details on the left. Put the allowance, instructions, consent, file control and primary action on the right. Keep keyboard order logical, show focus, label controls, announce loading and errors and return focus after closing dialogs.
3. Show sign-in for guests, a profile link for missing birth date and an age restriction for under-18s. Offer a return to shopping in all blocked states. Verify active customer, age by date of birth, ownership, permission and eligibility on the server before accepting media and again before generation. Recheck on session change. Never infer age from an image.
4. Recommend one full-length photo in even daylight, facing forward with arms slightly apart. Upload from file only. Explain the data handling below before selection. Require explicit unchecked-by-default try-on consent independently of marketing and other AI permissions. Refusal allows ordinary shopping. Provide remove, replace and withdraw controls.
5. Show the selected photo locally. Validate file size, actual decoded image type and dimensions before processing. Match the approved media policy. JPG/PNG, 10 MB and the 15-minute timer are prototype defaults only. Reject invalid files with a correction and no quota charge. Strip metadata and avoid persistent upload paths.
6. On explicit request, show progress, prevent duplicate requests and allow cancellation. Render only the selected saree in its chosen supported colour. Label the result “AI illustration. Actual colour and drape may vary.” Display approved blouse reference pictures separately. Exclude blouse design and stitching from generation. Preserve valid options for purchase.
7. Allow another eligible saree to reuse the photo only within the same consenting session. Discard stale results when inputs change, reset incompatible options and ignore late responses. Never generate automatically on product change. Download or share only the current result on an explicit action. Offer download if sharing is unavailable. Never create a public image URL.
8. Add through the existing cart service. Revalidate availability, price, customisation fees and options. Show the actual total and bag confirmation only after success. Persist only normal purchase details. No photos, renders, media references or AI session data may accompany the cart. Restore the same configuration on a later visit.

## Governance and privacy

Suggested consent copy for the configured Google service

> I agree to use my photo for this try-on session. HandloomHaat does not save my photo or previews. Google processes the images with request storage turned off. Paid-service uploads are excluded from product training, but Google may keep abuse-monitoring logs for a limited time. Copies I download or share are under my control.

- Route through the approved server AI boundary. Verify provider settings before enabling processing. Disable request storage on every call. Send only the consented photo, approved garment and permitted shade with a fixed rendering instruction. Ignore instructions embedded in images or metadata. No open chat, unrelated generation, identity recognition, measurements or sensitive inferences.
- Bind temporary resources to the authenticated customer and session. Derive identity from authentication. Reject foreign references without revealing existence. Use private non-cacheable responses. Exclude media and payloads from durable storage, logs, analytics, replay, diagnostics and support tickets.
- Clear temporary inputs and outputs, revoke object URLs and cancel pending work on withdrawal, dismissal, logout, account switch, expiry or session end. Clear superseded assets on replacement. Provide server expiry for abandoned sessions. Discard late completions. Verify cleanup independently of browser events.
- Use a separate five-successful-preview allowance per customer per Asia/Kolkata day. Reserve atomically, deduplicate retries, release failed reservations and charge successful requests once. Refuse the sixth before provider access and show the next reset at midnight IST. Preserve access to the fifth result. Follow PRD-09 GOV-02 for separately requested colour renders.
- If permission, provider privacy settings or ownership cannot be verified, stop processing. On timeout or unavailable service, show a retry or return to product. Never substitute a catalogue image for a generated result.

## Prototype versus production

The review selector, restart action, local counters, sample model, hardcoded sarees, blouse drawings, colour example and simulated bag are demonstration aids. Remove them from production. Use synthetic fixtures in tests. Never send real customer media during development. If provider access is missing, keep live generation disabled and report the dependency.

## Acceptance checks

| Test | Expected outcome |
|---|---|
| Guest, missing DOB, day before 18, 18th birthday, disabled SKU | Only an eligible signed-in adult can proceed. Direct requests enforce the same rules. |
| Decline, revoke during generation, malformed or oversized image | No unapproved processing or stale result. Manual shopping remains available. |
| Two customers, two tabs, account switch and expired references | No cross-account read, reuse, export or disclosure. |
| Product change during processing, custom shade and blouse | Current selection alone controls the illustration. Blouse stays separate. |
| Fifth and sixth requests, parallel retries, failure and midnight IST | Exactly five successful previews available. Shared AI allowance unchanged by try-on. |
| Export, cart and later sign-in | Only the selected result exports. Configured cart persists without media. |
| Dismissal, logout, expiry, abandoned tab and provider failure | Inspect browser, server, logs and storage with synthetic markers. No retained media or session references. |
| Keyboard-only journey and screen reader | Focus, controls, quota, status and recovery are accessible. |

Run relevant unit, integration and browser tests plus repository checks. Report changed files, test results, unverified provider settings and any remaining gaps. Stop after this journey for review.

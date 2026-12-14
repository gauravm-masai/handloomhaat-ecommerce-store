# CLAUDE.md

Rules and context for Claude Code on this project.

## Project

HandloomHaat is an online store for handloom sarees and ethnic wear made by weavers across India. Buyers care about the weave, the region and the maker, so make all three central to discovery and design.

This is Evaluation 1 of the LEAP AI Residency. It must be built from scratch with Claude Code, look and feel like a real store, and use a real database with simulated payment and delivery.

- **Shopper:** filters by weave and region, adds blouse stitching, buys.
- **Admin:** adds and edits products and weavers, sees and fulfils orders.

## Sources of truth

- `documents/27 HandloomHaat_ Evaluation 1 brief.docx`: what is required.
- `PLAN.md`: build order, daily schedule, demo script.
- `documents/Product Vision.pdf`: long-term direction. Not all of it is in this build.
- `product/`: PRDs, NFRs, architecture, design, brand, style guide. I write the PRDs; only PRD-01 exists so far. `PLAN.md` says `docs/`; use `product/`.
- `decisions.md`: my decisions, kept apart from your suggestions.
- `prompts/`: early prompts, kept as evidence.
- `logs/`: exported Claude Code sessions.

If these disagree, the brief wins. Tell me about the conflict.

## Deadlines (IST)

- Submit by **Fri 18 Dec 2026, 8:00 PM** (target 6 PM). Later pushes are not counted.
- Demo **Sat 19 Dec, 2–4 PM**: 6 minutes of demo, 6 of questions.

## Requirements

Core:

1. Sign up and log in.
2. Product list from the database.
3. Search and filter by weave, state, fabric and price.
4. Product page.
5. Cart saved in the database per user.
6. Checkout with a fake payment.
7. Order history for the user.
8. Admin page to add and edit products.

HandloomHaat specifics:

- Every product has name, weave, state of origin, fabric, weaver, price and image.
- Seed at least 25 products across at least 6 weaves, including Kanjeevaram silk.
- Blouse stitching costs ₹799 or 10% of the saree price, whichever is higher (my decision; the brief says ₹799 flat). It requires measurements, which are saved with the order.
- Custom colour adds 25% of the product price and 15 days.

Done when: a user can filter to Kanjeevaram silk sarees; stitching asks for measurements and adds the charge (₹799 for sarees up to ₹7,990); the measurements are on the order; a product added by the admin appears in the store.

Product direction (see `decisions.md`):

- Build it as a real e-commerce platform, not only a demo. Payment and delivery stay simulated.
- Design for a catalogue of 100 or more products. I supply the catalogue and images.
- Key features: virtual try-on and the craft passport. Never show sample data as "verified".

Extras, only after the core passes, one at a time:

- Virtual try-on and craft passport (provider and timing not yet decided).
- Roles and private pages (part of the core build in `PLAN.md`).
- Weaver pages, then wishlist, then 50-word AI weave stories.
- If time permits: "Use my location" (fills city and pincode), and reviews and ratings with an AI "Customers say" summary at 3 or more reviews, labelled "AI-generated from customer reviews".

## Stack (proposed)

Next.js, TypeScript (strict), Tailwind CSS, PostgreSQL, Prisma, an authentication library, Vercel. Separate development and production databases.

`product/architecture.md` confirms these choices. Update this section once it does.

## Architecture rules

- Flow is browser → server → database. Database access is server-side only.
- The server owns authorization, stock and pricing. Never trust prices, totals, roles or user IDs sent by the browser.
- Payment and delivery are local simulators. Never collect real payment credentials.
- Store money as integer paise.
- Users own cart items and orders. Weavers have products. Cart items link products to optional measurements.
- Order items snapshot price, product details and measurements, so later product edits do not change old orders.
- Keep payment state and shipping state separate. Shipping goes placed → packed → shipped → delivered.
- On payment success, recheck stock, save the order and items, update stock and clear the cart in one transaction.
- A unique checkout attempt ID prevents duplicate orders. A failed payment keeps the cart.
- Wishlist and try-on require login. Try-on is for adults, 5 a day. Never save try-on photos, and send `store: false` on every Gemini request.
- Cart, checkout and order history require login. Admin pages and actions require the admin role, checked on the server.
- A user cannot read another user's order, even by changing the ID in the URL.
- Different measurement sets stay as separate cart lines.
- Proposed, awaiting my review: one measurement set per configured line, charged per stitched saree.

## Quality targets (proposed)

- No horizontal overflow at 360, 768 and 1440 px.
- Keyboard-only checkout, labelled errors, visible focus, 4.5:1 text contrast.
- Mobile Lighthouse on catalog and product pages: performance 85+, accessibility 95+.
- Every screen handles loading, empty, error and success states.

## Working agreement

- One numbered component from `PLAN.md` per prompt.
- Read its PRD and design first. State acceptance criteria, affected files and tests before changing code.
- Keep changes focused, components small and validation shared.
- Use migrations and repeatable seeds.
- Explain every new dependency.
- No unrelated rewrites and no destructive resets.

Before a component is done:

1. Run lint, type checks, relevant tests and a production build.
2. Check normal and failure paths, on mobile and desktop where applicable.
3. Review the diff.
4. Explain the server action and database change in plain language. I have to explain it in the demo.
5. Record the evidence, then commit before starting the next component.

## Secrets and content

- The repository is public. No keys, passwords or personal data in code, docs, prompts, logs or commits.
- Keep secrets in ignored env files. `.env.example` lists names only.
- Use fictional demo data. Make no unsupported claims about real weavers. Credit image sources.

## Records

- Every session is saved with `/export`, redacted, and added to `logs/` with the date in the filename. Remind me to export at the end of a session.
- Keep failed prompts and corrections.
- Record my decisions separately from your suggestions.
- Explain things in plain words.

# CLAUDE.md

Rules and context for Claude Code on this project.

## Project

HandloomHaat is an online store for handloom sarees and ethnic wear made by weavers across India. Buyers care about the weave, the region and the maker, so make all three central to discovery and design.

This is Evaluation 1 of the LEAP AI Residency. It must be built from scratch with Claude Code, look and feel like a real store, and use a real database with simulated payment and delivery.

- **Shopper:** filters by weave and region, adds blouse stitching, buys.
- **Staff (the brief's "admin"):** adds and edits products and weavers, sees and fulfils orders.

## Two repositories

- **Main repository** (`handloomhaat-ecommerce-store`): the working repository. It holds the code, tests, documents, PRDs, logs and decisions.
- **Vercel deploy repository** (`handloomhaat-store`, a folder next to this one): the version deployed to Vercel. It holds the application code only, with no tests, documents, PRDs, logs or decisions.
- **Every code change** (under `src/`, `prisma/`, `public/` and the build or config files) is made in both repositories, kept identical, so what is deployed matches what was built and tested.
- **Everything else** (documents, PRDs, tests, logs, decisions, `CLAUDE.md`, `README.md`, scripts and other non-deployed files) goes only in the main repository.
- Test and verify in the main repository. Never commit, stage or push in either repository: I make all commits.

## Sources of truth

- `documents/27 HandloomHaat_ Evaluation 1 brief.docx`: what is required.
- `PLAN.md`: build order, daily schedule, demo script.
- `documents/Product Vision.pdf`: long-term direction. Not all of it is in this build.
- `product/`: PRD-01 to PRD-08, written by me.
- `brand/HandloomHaat-Brand-Guide.md`: **source of truth for all visual design**: colours, logo, homepage, typography, spacing, components and accessibility. The approved identity (Heritage Monogram, eight colours, desktop homepage) is final. Define colours only in `src/app/globals.css` and use the Tailwind tokens and shared components in `src/components/ui/`. No hardcoded colours, alternative branding or replacement logos; a test enforces this. Where the guide is silent, its "Implementation defaults" apply. Flag missing artwork instead of inventing it.
- `engineering/`: `Architecture.md` (structure), `Low-Level-Design.md` (how to build each part; read the relevant sections before coding) and `Coding-Practices.md` (how to work; follow it for every component); later NFRs, brand and style guide. `PLAN.md` says `docs/`; use these two folders.
- `decisions.md`: my decisions, kept apart from your suggestions.
- `prompts/`: early prompts, kept as evidence.
- `logs/`: exported Claude Code sessions.

My decisions in `decisions.md` and the PRDs override the brief and `PLAN.md` where they differ (flat ₹799 stitching, a single "admin", admin-updated delivery and sold-out states no longer apply). Note these in the README. Tell me about any new conflict.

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
- Load at least 100 products (the brief asks for 25) across at least 6 weaves, including Kanjeevaram silk, with 10 fictional weavers and sample history for the demo.
- Blouse stitching costs ₹799 or 10% of the saree price, whichever is higher (my decision; the brief says ₹799 flat). It requires measurements, which are saved with the order.
- Custom colour adds 25% of the product price and 15 days.
- Custom colour and stitching are built to order. Delivery is 5 days, plus 7 for stitching, plus 15 for custom colour.
- Prices include tax, shown separately on the invoice. Round percentage charges to the nearest rupee.
- The catalogue loads from a CSV and an image folder. Test data has 10 fictional weavers.

Done when: a user can filter to Kanjeevaram silk sarees; stitching asks for measurements and adds the charge (₹799 for sarees up to ₹7,990); the measurements are on the order; a product added by the admin appears in the store.

Product direction (see `decisions.md`):

- Build it as a real e-commerce platform, not only a demo. Payment and delivery stay simulated.
- Design for a catalogue of 100 or more products. I supply the catalogue and images.
- Key features: virtual try-on and the craft passport. No certificates or craft evidence anywhere. Use fictional makers and never imitate real certification marks.

Extras, only after the core passes, one at a time:

- Virtual try-on and craft passport (try-on shows the saree and custom colour only, as an illustration).
- Roles and private pages (part of the core build in `PLAN.md`).
- Weaver pages, then wishlist, then 50-word AI weave stories.
- If time permits: "Use my location" (fills city and pincode), and reviews and ratings with an AI "Customers say" summary at 3 or more reviews, labelled "AI-generated from customer reviews".

## Stack

Next.js (App Router), TypeScript (strict), Tailwind CSS, PostgreSQL on Supabase (database, file storage and the one-minute timer), Prisma 7, Better Auth, Zod, Vitest, Playwright, Google Gemini, Vercel. Separate development and production databases. The browser never talks to Supabase; Supabase Auth and its Data API are not used.

Confirmed on 15 Dec 2026. `engineering/Architecture.md` explains how they fit together.

## Architecture rules

- Flow is browser → server → database. Database access is server-side only.
- The server owns authorization and pricing. Never trust prices, totals, roles or user IDs sent by the browser.
- Payment and delivery are local simulators. Never collect real payment credentials.
- Store money as integer paise.
- Users own cart items and orders. Weavers have products. Cart items link products to optional measurements.
- Order items snapshot price, product details and measurements, so later product edits do not change old orders.
- Keep payment state and shipping state separate. Shipping goes placed → packed → shipped → delivered.
- Ready items never run out: build no stock counts or sold-out states. Weavers have unlimited capacity: build no capacity tracking.
- Uncustomised orders are packed 10 minutes after confirmation (a setting) and can be cancelled until then. Customised items cannot be cancelled. Returns within 7 days; same-product exchange only.
- Only a Human Finance Manager processes refunds. AI agents may cancel within the rules and raise refund requests.
- Payment is prepaid by UPI, card or net banking, simulated as success or failure. No cash on delivery. Prices include 18% GST (a setting). Returns: pickup and receipt run automatically, one minute each.
- Reports are totals only, for the Business Owner. Seed 60 days of sample orders. Artisan production also shows production stages and delivery performance (built on 18 Dec 2026, replacing the earlier "Coming soon" placeholders).
- The visitor funnel uses our own events table and an anonymous cookie ID; build it last. GA4 comes later.
- All AI features use Google Gemini. AI chat, stylist, image search and try-on need sign-in; guests are redirected to log in. The AI weave story and review summary are visible to everyone. Chat, stylist and image search share 20 messages a day.
- Loyalty: Silver on joining, Gold at ₹25,000, Platinum at ₹1,00,000, counted per calendar year and reset to Silver on 1 January. 1 point per ₹100, worth ₹1, lasting 12 months, credited on delivery. Discounted products neither earn nor use points. Delivery is free.
- Orders without customisation are packed, shipped and delivered automatically. For customised orders, the weaver or manager marks the work ready, then the AI Customer Support Agent starts the flow with no manual step (a server-side action recorded under the agent). Save the order and items and clear the cart in one transaction.
- Stitching and custom colour fees are each calculated on the base price before discounts.
- A unique checkout attempt ID prevents duplicate orders. A failed payment keeps the cart.
- Wishlist and try-on require login. Try-on is for adults, 5 a day. Never save try-on photos, and send `store: false` on every Gemini request.
- Cart, checkout and order history require login. There is no single "admin" role: staff pages and actions require the matching role (PRD-02), checked on the server. Human Customer Support views all orders and takes all complaints first; shipping is automatic. There is one Access Administrator. Wherever the brief or `PLAN.md` says "admin", it means these staff roles.
- A custom colour the product does not come in is previewed by AI (sign-in needed). Show that the render may not be accurate. Never save previews.
- An email with a customer account, active or deactivated, cannot be registered again. Reactivating a customer account is out of scope for now.
- Deleting a customer account (only with no active orders) deactivates it. Before confirming, tell the customer the email cannot be registered again and all data is deleted after 8 years. Reviews stay, shown as "Former customer".
- Staff have no self-service password reset: the Access Administrator resets them, and a database engineer resets the administrator.
- Shopper accounts and staff accounts are completely separate. A Mail Outbox login stands in for email and nothing else can read it.
- A user cannot read another user's order, even by changing the ID in the URL.
- Different measurement sets stay as separate cart lines.
- One measurement set per configured cart line; stitching is charged per stitched saree.
- Mixed orders pack 10 minutes after the last custom item is ready. If the AI agent cannot start shipping, start it at 23:59 IST.
- A production job is due on the order's promised delivery date.
- Diwali: Platinum members get a ₹15,000 coupon, valid to 31 December or 30 days if later; it cannot be used on discounted items. Exchanges are new orders credited with the original amount. Orders with nothing to pay are regular orders.
- Try-on needs age 18+ by date of birth. If AI fails, show "AI is not available right now".
- Settings: the Finance Manager owns GST and price percentages; Human Support owns the other settings.

## Quality targets (proposed)

- No horizontal overflow at 1440 px. **Mobile and tablet are out of scope for this build**: no mobile tests, checks or Lighthouse runs.
- Keyboard-only checkout, labelled errors, visible focus, 4.5:1 text contrast.
- Lighthouse on catalog and product pages (desktop): performance 85+, accessibility 95+.
- Every screen handles loading, empty, error and success states.

## Working agreement

- I give one item at a time. Build only that item.
- Read its PRD and design first. State acceptance criteria, affected files and tests before changing code.
- Keep changes focused, components small and validation shared.
- Use migrations and repeatable seeds.
- Explain every new dependency.
- No unrelated rewrites and no destructive resets.

Before a component is done:

1. Run lint, type checks, relevant tests and a production build.
2. Check normal and failure paths, on desktop (mobile is out of scope).
3. Review the diff.
4. Explain the server action and database change in plain language. I have to explain it in the demo.
5. Record the evidence. Never commit, stage or push: I make all commits. Wait for me before starting the next component.

## Secrets and content

- The repository is public. No keys, passwords or personal data in code, docs, prompts, logs or commits.
- Keep secrets in ignored env files. `.env.example` lists names only.
- Use fictional demo data. Make no unsupported claims about real weavers. Credit image sources.

## Records

- Every session is saved with `/export`, redacted, and added to `logs/` with the date in the filename. Remind me to export at the end of a session.
- Keep failed prompts and corrections.
- Record my decisions separately from your suggestions.
- Explain things in plain words.

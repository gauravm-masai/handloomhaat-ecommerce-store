# HandloomHaat

HandloomHaat is a custom desktop storefront for Indian handloom sarees and ethnic wear. Shoppers can explore a weaving tradition, meet the maker behind a piece, personalise an order and follow it through delivery. Staff and artisans use the same application to manage the work behind each sale.

Built with Claude Code for Evaluation 1 of the LEAP AI Residency.

> **Demo environment** — Payments, delivery and email are simulated. Maker profiles and demo records are fictional. Use test details only. Gemini requests use an external service and may incur charges.

[Local setup](#local-setup) · [Demo walkthrough](#demo-walkthrough) · [Testing](#testing) · [Deployment](#deployment) · [Project documentation](#project-documentation)

## Explore the application

| Area | What you can do |
| --- | --- |
| Discovery | Search and filter by weave, region, fabric and price. Browse collections, weaver profiles, stories and lookbooks. |
| Product details | Inspect images, read reviews and select available options such as blouse stitching or custom colour. |
| Shopping | Save favourites, manage a bag, add blouse stitching with measurements or a custom colour in the customisation studio, apply offers and complete simulated checkout. At checkout, "Use my location" fills the delivery city, state and PIN code for you to edit. |
| Account | Manage addresses, measurements, preferences, security, membership and loyalty points. |
| After purchase | View invoices, track orders, request cancellations, returns or exchanges, write reviews and raise support tickets. |

### AI features

- **Personal stylist** — Signed-in shoppers can describe an occasion or supply an inspiration or wardrobe photo. The server applies the budget and uses catalogue prices.
- **Virtual try-on** — Signed-in adults can consent to preview eligible products on their own photo. The daily limit is five previews.
- **AI colour preview** — In the customisation studio, a signed-in shopper who has chosen a custom colour can ask for an AI picture of the piece in that colour. It is labelled as AI-generated and may not be accurate. It uses the product's own catalogue photo and is never saved.
- **Image search, customer support and reviews** — Shoppers can search by picture and ask the AI chat for help. Product pages can summarise customer reviews, labelled as AI-generated.
- **AI weave story** — Each product page shows a short story of about 50 words about its weave and state, labelled as AI-generated. Everyone can read it, guests included. Stories are written ahead of time and saved (see [Populate a new development database](#3-populate-a-new-development-database)), so visiting a page never calls the AI.

Stylist, support chat, image search and AI colour previews share a daily allowance of 20 per shopper. Try-on has its own allowance of five. All AI features need sign-in and the shopper's saved AI choice in My Account, Preferences, except the weave story and review summary, which are public.

The application does not persist stylist conversations, stylist photos, try-on photos or generated previews. The only saved AI text is the public weave stories and review summaries. See the [AI governance and privacy requirements](product/PRD-09-AI-Governance-Guardrails-Data-Privacy.md) for scope and safeguards.

### Staff and artisan workspaces

Sign in and open `/internal`. Permissions determine which tools each person sees. The initial Access Administrator manages access. Assign functional roles to staff accounts to explore the other areas.

> **Demo staff logins** — Each fixture staff member in `data/test/HH-CSV/staff.csv` signs in with the email in that file, which is `firstname.lastname@handloomhaat.in` (for example `isha.iyer@handloomhaat.in`), and the shared demo password. The five artisan logins are linked to existing maker profiles by `weaver_code` in that file. Kavitha Elango (S16) is the login for the maker profile of the same name (WV001); the other four artisan logins have their own names, which do not match their makers, so "My profile" names the linked maker before you save. Asha Menon is managed in the database and is not part of the fixtures.

| Workspace | Responsibilities |
| --- | --- |
| Access | Staff accounts, roles, permissions and AI identities |
| Catalogue | Products, variants, categories, collections and previews |
| Artisan management | Maker profiles, product assignments and production jobs |
| Maker | Personal profile, assigned work and earnings |
| Marketing | Storefront content, campaigns, offers, membership and loyalty rules |
| Support | Tickets, orders, returns and refund requests |
| Finance | Invoices, payments, refunds and financial queries |
| Analytics | Sales, products, customers, artisans, marketing, support and finance reports |

## Local setup

Use **Node.js 22.12 or later**, npm and a dedicated development Supabase project for PostgreSQL and Storage. Run commands from the repository root.

> **Fresh clone** — Git includes starter content in `data/content/`. Catalogue CSVs, product photos, hero assets and demo test data are excluded. For a populated store, obtain the matching data folders from the project owner or use an authorised, preloaded development environment. Skip imports on a preloaded database.

### 1. Configure the environment

Copy [.env.example](.env.example) to `.env` if it does not already exist. Keep credentials out of Git.

| Variables | Local configuration |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Pooled PostgreSQL URL for the application and direct URL for migrations |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Project URL and server-side key for media storage |
| `APP_URL`, `APP_ENV` | Set to `http://localhost:3000` and `development` respectively |
| `AUTH_SECRET`, `TIMER_SECRET` | Separate random secrets for login sessions and scheduled requests |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | First administrator. Leave the password blank for local setup to generate one in `.env`. |
| `SEED_SHOPPER_*` | Demo shopper credentials where needed |
| `SEED_OUTBOX_EMAIL`, `SEED_OUTBOX_PASSWORD` | The Mail Outbox sign-in. `npm run setup:staff` creates it and fills a blank password. Sign in at `/internal` to read simulated emails at `/internal/mail`. The demo uses the database administrator's address (`DB_ADMIN_CONTACT_EMAIL`) |
| `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` | Server-side key for AI features. Try-on and colour previews generate pictures and require billing. The image model override is optional. |

### 2. Install and initialise

```sh
npm ci
npm run db:check
npm run db:migrate
npm run setup:staff
```

Expect `Database connection: OK` before migrating. Migrations create the schema and generate the Prisma client. Rerun staff setup after permission changes.

### 3. Populate a new development database

Place catalogue batches in `data/catalog/` and hero campaigns in `data/heroes/`. Review the [catalogue import guide](engineering/Catalogue-Import.md) for file layout and storage requirements. Public derivatives belong in `handloomhaat-catalog` and private originals in `handloomhaat-masters`.

```sh
npm run catalog:dry-run
```

**Review the proposed changes before importing.** Reimporting replaces catalogue fields with file values and removes staff-added product photos. Withdrawn products remain withdrawn. Hero and homepage content seeds preserve subsequent edits.

```sh
npm run catalog:import
npm run catalog:verify
npm run import:heroes -- --dry-run
```

After checking the hero preview, load campaigns and starter content in order.

```sh
npm run import:heroes
npm run seed:content
npm run seed:editorial
npm run seed:offers
npm run weave-stories
```

`npm run weave-stories` needs `GEMINI_API_KEY`. It writes an AI weave story for every weave and state that has none, never changes a saved story, and can be run again after adding products with a new weave or state. Without it, product pages simply show no story. `npm run seed:content` adds only strings and settings that are missing, so run it again after an update to pick up new ones.

### 4. Run the application

Start the storefront with `npm run dev`. In a second terminal, run `npm run timer` to advance due orders, returns and loyalty work every minute. For a single pass, use `npm run timer -- --once`.

Open the [storefront](http://localhost:3000) or [staff workspace](http://localhost:3000/internal).

## Demo walkthrough

1. Open the [catalogue](http://localhost:3000/products) and filter to the Kanjeevaram weave. Open a saree and read its weave story, craft passport and maker.
2. Choose **Customise in studio**. Pick a custom colour and ask for an AI preview. Then add blouse stitching: it asks for measurements and adds the charge (₹799 for sarees up to ₹7,990, otherwise 10% of the price).
3. Add the piece to the bag, check out, and use "Use my location" on the delivery address. Complete the simulated payment.
4. Open [My orders](http://localhost:3000/account/orders) to see the invoice, the tracking history and the measurements saved on the order.
5. Sign in to the [staff workspace](http://localhost:3000/internal) with the Catalogue role, add a product, and find it in the store. Then locate the order in Support or its invoice in Finance.
6. Optional, with Gemini: open the [stylist](http://localhost:3000/stylist) and try “Suggest a handloom saree under ₹8,000 for a daytime wedding.”

Orders without customisation are packed 10 minutes after confirmation and then move on automatically, one step a minute, while `npm run timer` runs. For a short demo, show orders already placed earlier at different stages and place one live order to show the wait begin.

## Testing

Use a dedicated development database. Integration tests create and remove records. Browser tests require appropriate fixture data and credentials.

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm run typecheck` | Generate Next.js route types and check TypeScript |
| `npm run test:unit` | Run Vitest unit tests |
| `npm run test:integration` | Check database-backed rules |
| `npx playwright install chromium` | Install the browser before the first end-to-end run |
| `npm run test:e2e` | Build and run desktop Chromium tests on port 3100 |
| `npm run build` | Generate the Prisma client and build Next.js |

If port 3100 is occupied, set `E2E_PORT`. For timeouts against a remote development database, try `npm run test:e2e -- --workers=1`.

## Deployment

Configure separate hosting secrets and the deployed `APP_URL`. Keep `APP_ENV=development` local. Apply migrations to the target database, initialise roles, provision media and content, then run `npm run build` and `npm start` on the Node.js host.

After the first deploy, run `npm run seed:content` and `npm run weave-stories` against the production database. The weave stories need `GEMINI_API_KEY` in that shell. A menu row for the dropped "Our story" page (`/our-story`) from an earlier seed, if present, should be deleted from `nav_item`.

Configure Supabase Cron or another scheduler to send an authenticated `POST` to `/api/timer` every minute with `Authorization: Bearer <TIMER_SECRET>`. Store the secret in the scheduler's secret store. Verify that due orders advance. For planned downtime, `MAINTENANCE_MODE=on` returns HTTP 503.

## Project documentation

The application uses Next.js 16 App Router, React 19, TypeScript and Tailwind CSS 4. Better Auth handles sessions. Prisma 7 connects to PostgreSQL, Sharp processes images and Supabase Storage serves media.

| Path | Contents |
| --- | --- |
| [src/app](src/app) | Storefront, internal pages and API routes |
| [src/modules](src/modules) | Business rules and services |
| [src/components](src/components) | Shared user interface components |
| [prisma](prisma) | Schema and migrations, including custom checks, partial indexes, audit triggers and row-level security |
| [scripts](scripts) | Imports, seeds, demo utilities and scheduled work |
| [tests](tests) | Unit, integration and browser suites |
| [product](product) | Role-specific requirements and AI governance |
| [engineering](engineering) | [Architecture](engineering/Architecture.md), [low-level design](engineering/Low-Level-Design.md) and [coding practices](engineering/Coding-Practices.md) |

### Scope and decisions

The [decision log](decisions.md) and the product requirements override the original brief and plan where they differ:

- **Blouse stitching** costs the higher of ₹799 and 10% of the saree price, not a flat ₹799. Custom colour adds 25% and 15 days. Both fees are worked out on the price before discounts.
- **One "admin" is replaced by staff roles.** Every staff page and action needs the matching role, checked on the server, and there is one Access Administrator.
- **Delivery is automatic.** Staff do not update delivery by hand. Orders pack, ship and deliver on a timer; customised orders start once the weaver or manager marks the work ready.
- **Ready pieces never sell out.** There are no stock counts or sold-out states, and weavers have unlimited capacity.
- **Cancellations and returns** apply to a whole order line. Categories and collections go live on creation.
- **"Our story" is not built.** The weaver and story pages cover the brand narrative.
- **Production stages and delivery performance are built.** They replace the "Coming soon" placeholders in PRD-08 and CLAUDE.md, at the owner's request, and are read-only reports from existing order and job data.
- **Later, not in this release:** mobile and tablet layouts are out of scope. This evaluation targets desktop browsers.


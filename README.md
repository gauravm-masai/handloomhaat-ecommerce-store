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
| Shopping | Save favourites, manage a bag, apply offers and complete simulated checkout. |
| Account | Manage addresses, measurements, preferences, security, membership and loyalty points. |
| After purchase | View invoices, track orders, request cancellations, returns or exchanges, write reviews and raise support tickets. |

### AI features

- **Personal stylist** — Signed-in shoppers can describe an occasion or supply an inspiration or wardrobe photo. The server applies the budget and uses catalogue prices.
- **Virtual try-on** — Signed-in adults can consent to preview eligible products on their own photo. The daily limit is five previews.
- **Customer support and reviews** — AI chat helps shoppers with questions. Product pages can summarise customer reviews. Stylist and support chat share a daily allowance of 20 messages per shopper.

The application does not persist stylist conversations, stylist photos, try-on photos or generated previews. See the [AI governance and privacy requirements](product/PRD-09-AI-Governance-Guardrails-Data-Privacy.md) for scope and safeguards.

### Staff and artisan workspaces

Sign in and open `/internal`. Permissions determine which tools each person sees. The initial Access Administrator manages access. Assign functional roles to staff accounts to explore the other areas.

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
| `SEED_SHOPPER_*`, `SEED_OUTBOX_*` | Demo shopper and simulated mail outbox credentials where needed |
| `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` | Server-side key for AI features. Try-on requires billing. The image model override is optional. |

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
```

### 4. Run the application

Start the storefront with `npm run dev`. In a second terminal, run `npm run timer` to advance due orders, returns and loyalty work every minute. For a single pass, use `npm run timer -- --once`.

Open the [storefront](http://localhost:3000) or [staff workspace](http://localhost:3000/internal).

## Demo walkthrough

1. Sign in as a shopper and open the [stylist](http://localhost:3000/stylist). Try “Suggest a handloom saree under ₹8,000 for a daytime wedding.”
2. Open a recommendation and inspect its weave, maker and price. Without Gemini, start from the [catalogue](http://localhost:3000/products).
3. Choose available options, add the item to the bag and complete simulated checkout.
4. Open [My orders](http://localhost:3000/account/orders) to check the invoice and tracking history.
5. In a separate browser profile, sign in with the appropriate staff role and locate the same order in Support or its invoice in Finance.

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

Use the [decision log](decisions.md) and product requirements when they differ from the original brief or plan. Blouse stitching costs the higher of ₹799 and 10% of the saree price. Cancellations and returns apply to a whole order line. Categories and collections go live on creation.

This evaluation targets desktop browsers. Weavers and Stories cover the brand narrative. AI-generated weave stories are outside the current implementation.


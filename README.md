# HandloomHaat

An online store for handloom sarees and ethnic wear. Evaluation 1 of the LEAP AI Residency, built with Claude Code.

## What is built

- **Shoppers:** accounts; catalogue with search and filters by weave, state, fabric and price; product page with blouse stitching and custom colour; bag saved per user; checkout with a simulated payment; orders, invoice, tracking, cancellation, returns and exchange; membership, points, offers and reviews; weaver pages, stories and lookbook; help, tickets and AI support chat.
- **Staff** (at `/internal`, each role sees only its own work): access management, catalogue, makers and production jobs, marketing and loyalty, customer support, finance.

Payment, delivery and email are simulated. Makers and demo records are fictional. Never enter real payment details.

**Virtual try-on:** signed-in adults only, with consent, 5 previews a day; the photo and preview are never saved. It needs a `GEMINI_API_KEY` on a billed Google project.

**AI stylist:** signed-in shoppers ask for suggestions in words or with an inspiration or wardrobe photo. The server applies the budget and shows its own prices. Conversations and photos are never saved. It shares 20 AI messages a day with support chat.

**Not built:** the AI weave story. **Dropped:** "Our story" (the Weavers and Stories pages cover it). Links to missing pages can be hidden in `src/config/navigation.ts`; none are hidden now.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, Prisma 7 and PostgreSQL on Supabase. See `engineering/Architecture.md`.

## Set up

Needs Node.js 22.12 or later.

1. `npm install`
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` (pooled connection) and `DIRECT_URL` (direct connection) from the development database.
3. `npm run db:check`, then `npm run db:migrate` to create the tables
4. `npm run setup:staff` to create the roles, permissions and first staff login from the `SEED_*` values
5. `npm run dev`

The `SUPABASE_*` values are needed for pictures and uploads, and `GEMINI_API_KEY` for the AI chat and review summaries. Without it they say AI is not available.

## Load the data

1. `npm run import:catalog` loads products, weavers and pictures from `data/catalog`.
2. `npm run import:heroes` loads the hero campaigns and pictures from `data/heroes` (`-- --dry-run` checks only).
3. `npm run seed:content` adds the starting homepage text, menus and curated lists from `data/content`.
4. `npm run seed:editorial` adds the stories and lookbooks; `npm run seed:offers` adds sample offers.

The first three are safe to repeat. The hero import and content seed never overwrite edits made later. The catalogue import does: the files win for what they hold (names, prices, categories, collections, personalisation) and photos added by staff are removed. Product codes, SKUs and page addresses stay the same, and a withdrawn product stays withdrawn. Run `npm run catalog:import -- --dry-run` first to see what would change.

For the demo, `npm run demo:earnings` (development only) adds made-up earnings to finished jobs. After a change to staff permissions, run `npm run setup:staff` against each database.

## Where decisions differ from the brief

`decisions.md` and the PRDs override the brief and `PLAN.md`: flat ₹799 stitching is replaced by ₹799 or 10%, a single "admin" by staff roles, admin-updated delivery and sold-out states no longer apply, and a cancellation or return covers a whole order line, not some of its units. Categories and collections have no draft or withdrawn state: they are live as soon as they are created (PRD-03 gives the Catalog Manager publish and withdraw).

## Checks

| Command | Does |
| --- | --- |
| `npm run lint` | Lint |
| `npm run typecheck` | Type check |
| `npm run test:unit` | Unit tests |
| `npm run test:integration` | Database rule tests against the development database. They make and remove their own records |
| `npm run test:e2e` | Browser tests. Run `npx playwright install chromium` once first. Against a remote database, add `-- --workers=1` if tests time out |
| `npm run build` | Production build |

## The timer

Orders, returns and loyalty work move on a one-minute timer.

- **Development:** with `APP_ENV=development`, run `npm run timer` beside `npm run dev`.
- **Production:** set `TIMER_SECRET`, then have Supabase Cron call the site every minute. Not yet set up. Run this once in the production database's SQL editor, with your own address and secret, and never save the filled-in version in the repository:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('handloomhaat-timer', '* * * * *', $$
  select net.http_post(url := 'https://YOUR-SITE/api/timer', headers := '{"Authorization": "Bearer YOUR-TIMER-SECRET"}'::jsonb);
$$);
```

## Database

`prisma/schema.prisma` holds the tables, columns and keys. Checks, partial indexes, the audit log trigger and row level security are written by hand at the end of the migration files. After changing the schema, run `npx prisma generate`.

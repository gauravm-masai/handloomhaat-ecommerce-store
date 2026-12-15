# HandloomHaat

An online store for handloom sarees and ethnic wear. Evaluation 1 of the LEAP AI Residency, built with Claude Code.

Status: app scaffold, database tables, catalogue import and a database-driven homepage.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, Prisma 7 and PostgreSQL on Supabase. See `engineering/Architecture.md`.

## Set up

Needs Node.js 22.12 or later.

1. `npm install`
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` (pooled connection) and `DIRECT_URL` (direct connection) from the development database.
3. `npm run db:check`, then `npm run db:migrate` to create the tables
4. `npm run dev`

## Load the data

1. `npm run import:catalog` loads products, weavers and pictures from `data/catalog`.
2. `npm run import:heroes` loads the hero campaigns and pictures from `data/heroes` (`-- --dry-run` checks only).
3. `npm run seed:content` adds the starting homepage text, menus and curated lists from `data/content`.

All three are safe to repeat and never overwrite edits made later.

## Where decisions differ from the brief

`decisions.md` and the PRDs override the brief and `PLAN.md`: flat ₹799 stitching is replaced by ₹799 or 10%, a single "admin" by staff roles, and admin-updated delivery and sold-out states no longer apply.

## Checks

| Command | Does |
| --- | --- |
| `npm run lint` | Lint |
| `npm run typecheck` | Type check |
| `npm run test:unit` | Unit tests |
| `npm run test:integration` | Database rule tests against the development database. They roll back |
| `npm run test:e2e` | Browser tests. Run `npx playwright install chromium` once first |
| `npm run build` | Production build |

## Database

`prisma/schema.prisma` holds the tables, columns and keys. Checks, partial indexes, the audit log trigger and row level security are written by hand at the end of the migration files. After changing the schema, run `npx prisma generate`.

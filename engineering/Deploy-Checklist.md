# Deploy checklist: HandloomHaat on Vercel

Written 18 Dec 2026. Plain steps, in order. Nothing here contains a secret.

## 0. Decisions to settle first

- **Database:** reuse the current Supabase project for the first deploy, or create a separate production one (section 2). CLAUDE.md says "separate development and production databases", so reusing is a deviation. Record the choice in `decisions.md`.
- **Submission repository:** the brief's submission is the original repository. The light repository below is only for Vercel. Do not let it replace the submitted one.

## 1. Build the light repository

Verified on 18 Dec: this file set installs with `npm ci` and passes `npm run build` with no `.env` file (13 MB).

Copy these into a new empty folder, then `git init` and commit there yourself:

| Keep | Why |
|---|---|
| `src/` | the app |
| `prisma/` (schema and migrations) | the build runs `prisma generate`; migrations create the tables |
| `prisma.config.ts` | Prisma 7 needs it to generate |
| `public/` (includes `public/brand` logos and sign-in picture) | served by the site |
| `package.json`, `package-lock.json` | dependencies |
| `next.config.ts`, `tsconfig.json` | build config |
| `.gitignore`, `.env.example` | keeps `.env` out; lists variable names |
| `README.md` (optional, short) | explains the repository |

Leave out: `tests/`, `scripts/`, `data/`, `brand/`, `documents/`, `product/`, `engineering/`, `logs/`, `prompts/`, `poc/`, `PLAN.md`, `CLAUDE.md`, `decisions.*`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`.

Notes:
- `scripts/` is not needed to run the site. Run the setup commands (section 3) from your **original** repository, pointed at the target database.
- The light repository has no lint or test setup. Lint and test in the original.
- Never copy `.env`.
- The light repository is public as well: check it holds no keys or personal data before pushing.

## 2. Database

**Option A: reuse the current Supabase project (fastest).**
- Migrations, staff accounts, catalogue, images and content already exist, so section 3 is skipped.
- Risks: your local tests, `auth` test leftovers and any catalogue command act on the live site's data. Stop running tests and `catalog:*` or `testdata:*` commands against it while the site is live. Keep `APP_ENV=development` in your local `.env` only, never in Vercel.
- Record in `decisions.md` that production shares the development database for the submission.

**Option B: new production Supabase project (matches CLAUDE.md).**
- Needs: migrate, staff setup, catalogue and image import (the CSV and images live only on your computer), test-data import, content seed, weave stories. Allow several hours.
- Set `PRODUCTION_PROJECT_REF` locally so the catalogue reset refuses to touch it.
- Switch off the Supabase Data API on the new project.

## 3. Prepare the target database (Option B only)

Run from the original repository, with `.env` pointing at the target database:

1. `npm run db:migrate`
2. `npm run setup:staff`
3. Catalogue import (`catalog:dry-run`, then `catalog:import`) and heroes (`import:heroes`)
4. `npm run testdata:rehearse`, then `testdata:import` (sample history)
5. `npm run seed:content`, `seed:offers`, `seed:editorial`, `seed:taglines`
6. `npm run weave-stories` (needs `GEMINI_API_KEY`)

## 4. Vercel project

1. Import the light repository. Framework: Next.js (auto). Node 22 or later (set in `package.json` `engines`).
2. Build command stays `npm run build`. Install command stays default.
3. Environment variables (Production): `DATABASE_URL` (pooled), `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `AUTH_SECRET`, `TIMER_SECRET`, `GEMINI_API_KEY`, `APP_URL`, `SEED_*` only if you run seeds from Vercel (you do not), and the four contact name and email variables.
   - `APP_URL` is the exact public address: `https://...`, no trailing slash.
   - Leave `APP_ENV` unset. Leave `MAINTENANCE_MODE` empty.
   - `AUTH_SECRET` and `TIMER_SECRET` are two different random values. With Option A, reusing local values is fine; for Option B, make new ones.
4. Deploy. If you add or change a variable later, redeploy.

## 5. The one-minute timer

Vercel's free plan runs cron only once a day, so use Supabase Cron.
1. In Supabase, enable `pg_cron` and `pg_net`.
2. Schedule a job every minute: `POST https://<APP_URL>/api/timer` with header `Authorization: Bearer <TIMER_SECRET>`. Keep the secret in Supabase Vault, not in the job text.
3. Stop any local `npm run timer` so two timers do not run.
4. Verify: place an order, wait past the packing delay (10 minutes), and see it move to packed.

## 6. Smoke test on the live URL

Shopper:
- [ ] Home, catalogue, filter to Kanjeevaram silk, product page, images load.
- [ ] Sign up, log in, log out, log in again (session persists across pages).
- [ ] Add a saree with stitching: measurements asked, ₹799 added (or 10% above ₹7,990).
- [ ] Cart survives a refresh. Checkout with fake payment succeeds; a failed payment keeps the cart.
- [ ] Order history shows the order with measurements. Another user's order URL is refused.
- [ ] Password reset: the Mail Outbox link points at the Vercel address, not localhost.

Staff:
- [ ] Staff login works (separate from shopper login).
- [ ] Add a product as the right role; it appears in the store.
- [ ] Orders list; reports show totals.

AI (needs sign-in):
- [ ] Stylist, image search and try-on work, or show "AI is not available right now".
- [ ] Weave story shows to guests.

Operations:
- [ ] Timer advances an order (section 5).
- [ ] No keys in page source or in the repository.
- [ ] Maintenance mode returns 503 if switched on, then switch it off.

## 7. Quality evidence

- [ ] Run Lighthouse (desktop) on the live catalogue and product pages. Targets: performance 85+, accessibility 95+. Local mobile scores were 73 to 82; mobile is out of scope, so use desktop only.
- [ ] Save the results in the evidence folder and note the date.
- [ ] No horizontal overflow at 1440 px.

## 8. Before the deadline (Fri 18 Dec, 8:00 PM IST)

- [ ] The original repository holds everything: code, README, `decisions.md`, logs. Pushes after 8:00 PM do not count.
- [ ] README notes the live URL, the demo logins (shared privately, not in the repository), and where my decisions override the brief.
- [ ] `/export` this session, redact, and add it to `logs/`.

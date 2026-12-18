# Session log: live checkout payment failing (transaction timeout)

Date: 18 Dec 2026 (IST) · Tool: Claude Code (VS Code) · Model: Claude Sonnet 5.5

This is a written summary of the session, not a raw `/export`. Run `/export` and add the redacted transcript to `logs/raw/` if the raw record is needed. No keys, passwords, connection strings or personal data appear here.

## Prompts, in order

1. A screenshot of the live checkout's payment step showing "We could not complete this. Please try again." with the note "payment is failing on live app".
2. Four Vercel runtime log lines from the production deployment, pasted after my request for the real error.
3. "Have you made changes to deploy repository?"
4. "Generate logs for this session."

## What was found

- The banner is the checkout's generic `checkout.pay.error` text. `CheckoutForm` shows it when the payment action throws or returns "invalid" (`src/components/checkout/CheckoutForm.tsx`).
- The success path of `confirmCheckout` (`src/modules/checkout/service.ts`) does many queries in one Prisma transaction. A simulated failed payment returns early, so it still showed the normal failure message.
- Vercel logs confirmed it: `P2028`, "transaction timeout was 5000 ms, however 5316 ms passed" on `order.create()`. Prisma's default interactive transaction timeout is 5 seconds, and the live database round trips are slower than local.
- A second error, `P2003` foreign key violation on `order_item_order_id_fkey`, appeared on a later attempt. Each error was preceded by the pg warning "client.query() when the client is already executing a query". Probable cause: the same timeout cut the transaction off while the order and its items were still being written. Not proven separately; if it persists after the fix it is a separate bug.

## Decisions (Claude's suggestions, not mine)

- Raise the transaction limits for the whole app instead of editing each transaction.
- Check that the Vercel Functions region matches the Supabase region, since a 5-second checkout points to a distance problem.

## What was done

- Edited `src/lib/db.ts` in both repositories, identically: `transactionOptions: { maxWait: 10_000, timeout: 30_000 }` on the `PrismaClient`, with a short comment. `tsc --noEmit` passed.
- Tests, lint and a production build were not run in this session.
- Nothing was staged, committed or pushed in either repository.

## Server action and database change, in plain words

Paying calls `payForOrder`, which calls `confirmCheckout`. It opens one database transaction, so the order, items, invoice, points use and the emptied bag are saved all together or not at all. Prisma used to cancel any transaction after 5 seconds. Now it waits up to 10 seconds to start one and lets it run up to 30 seconds. No database schema or data changed.

## Open items

- Commit and push `handloomhaat-store`, then retry a successful payment on live.
- If it still fails, read the new Vercel log line.
- Compare the Vercel Functions region with the Supabase region.
- Run `/export` and add the redacted transcript to `logs/raw/`.

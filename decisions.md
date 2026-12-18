# Decision log

My decisions are kept apart from Claude's suggestions.

## 14 Dec 2026: after the product vision review

### My decisions

| Topic | Decision |
| --- | --- |
| Product intent | Build a real e-commerce platform, not only a demo. |
| Demo shopper | Chosen at demo time. It does not affect the build. |
| Key feature | Virtual try-on, alongside the craft passport. |
| Catalogue | At least 100 products. Mix decided at the next build stage; the design must not limit it. |
| Shipping market | Not a build constraint, since nothing is really shipped. |
| Catalogue and images | I will supply both. |
| Try-on proof of concept | Do it before the PRDs, with Google first. |

### Claude's suggestions, not yet decided

- Test try-on with a few saree images before committing to a provider.
- Build try-on only after the core journey works on the live site.
- Include product categories, optional sizes and pagination in the data design.
- Keep prices in rupees and give addresses a country field.
- Do not store shoppers' try-on photos. Cap attempts per user to control cost.

## 14 Dec 2026: after the PRD-01 review

### My decisions

| Topic | Decision |
| --- | --- |
| Scope and timing | I think all of PRD-01 can be built tonight. Build order still to be agreed. |
| Cart | Login required. No guest cart for now. |
| Sign-in | Email and password, including password reset. Other methods later. |
| Try-on access | Signed-in adults only, with a daily limit. |
| Custom colour | Include it, assuming every colour is available. No producer approval; exceptions later. |
| PRD-02 to PRD-07 | I am writing them and will share them. |
| Support, loyalty and returns (J21, J23 to J28) | Work on them on Thursday 17 Dec. |
| Documents | Keep product documents in `product/`. Remove `docs/`. This log lives at the project root. |
| Password reset delivery | Simulated, as long as it can be demonstrated end to end. |
| Custom colour price and time | 25% of the product price and 15 extra days. |
| Blouse stitching price | ₹799 or 10% of the saree price, whichever is higher. Differs from the brief's flat ₹799. |
| Product details | Fabric and weaver (with weave and state) on every product. |
| Added to PRD-01 | AI weave story, "Use my location", AI review summaries. |
| Weaver pages | Covered in another PRD. |
| Wishlist | Signed-in users only. |
| Try-on limit | 5 a day. |
| Try-on data | No data stored by Google, using its storage setting. |
| Offers and points | To be covered in PRD-05. |
| Cancellation and return windows | To be covered in PRD-06. |

### Claude's note on try-on data

Request storage is now turned off. Google's documentation says abuse-monitoring logs may still be kept for a limited period, so PRD-01 [82] says that rather than "nothing is stored".

## 14 Dec 2026: after the PRD-02 review

### My decisions

| Topic | Decision |
| --- | --- |
| Orders | Human Customer Support views all orders and updates shipping in this build. |
| Admin | Keep the functions separate, with separate logins. No single admin role. |
| Staff pages | Check that typing a staff address directly is refused. |
| Simulated email | A pseudo user's outbox receives order mail, reset links and new-staff links. It can do nothing else, and no one else can open it. |
| First administrator | Created by Claude with a strong username and password. |
| Staff who shop | Two separate accounts. Shopper and internal data are completely separate. |
| Sign-in safety | Standard rules, like Amazon's. |
| Account deletion | Customers only, and only with no active orders. |
| Permission lists | Covered in each PRD. |
| Change history screens | Out of scope for this build. |

### Claude's choices filling gaps, for my review

- Sign-in values in PRD-02 J08. Amazon does not publish a full retail policy, so these are not Amazon's.
- "Active order" includes open returns and refunds.
- The first administrator is created by the setup script; the password is never written to the repository or chat.

## 14 Dec 2026: account deletion

### My decisions

| Topic | Decision |
| --- | --- |
| Deleted accounts | Move all details to archive tables and delete them from the main orders table. Replaces the earlier suggestion to strip name and contact details. |
| Sign-in rules and first administrator | Accepted as proposed. |

### Claude's choices filling gaps, for my review

- "All details" includes profile, addresses, measurements, cart, wishlist, reviews and tickets, but not passwords.
- Archived records are not shown on any screen, and sales totals still include them.

## 14 Dec 2026: reviews and retention

### My decisions

| Topic | Decision |
| --- | --- |
| Reviews after account deletion | Keep them without a name. |
| Archive retention | Follow Indian law. |

### Claude's choices filling gaps, for my review

- Order, invoice and payment records: 72 months from the GST annual return due date.
- Other archived personal data and logs: one year, then erased.
- Review photos are removed, since they may identify the person.
- These come from secondary summaries, not the official texts, and are not legal advice. Check before a real launch.

## 14 Dec 2026: after the PRD-03 review

### My decisions

| Topic | Decision |
| --- | --- |
| Catalogue loading | CSV and image folder for bulk upload. |
| Blouse measurements | I will confirm; Claude to research a starting list. |
| Custom colour | Made to order. |
| Delivery time | 5 days ready stock, plus 7 for stitching, plus any colour time. |
| Tax | Shown prices include tax; the invoice shows it separately. |
| Paise | Round to the nearest rupee. |
| Test weavers | Set up 10 as test data. |

### Claude's choices filling gaps, for my review

- Ten blouse measurements and their ranges. Ranges are Claude's own, to be confirmed with a tailor.
- Catalog permission table, required fields, CSV columns and try-on eligibility in PRD-03.
- Only one of two shoppers can buy the last unit.

## 14 Dec 2026: stock and bulk upload

### My decisions

| Topic | Decision |
| --- | --- |
| PRD-03 proposals | Permission table, required fields and try-on settings accepted. |
| Bulk upload | A backend script run only by me. |
| No inventory | Items can still be bought; they take longer to produce. |
| Combined charges | Each fee is calculated separately on the base price before discounts. |
| Cancelled and returned stock | Added back automatically before production starts; afterwards only if Support confirms it can be resold. |

### Claude's choices filling gaps, for my review

- Production adds 15 days by default, set per product.

## 14 Dec 2026: simplifying fulfilment

### My decisions

| Topic | Decision |
| --- | --- |
| Weaver capacity | Unlimited. No capacity tracking. |
| Stock | Handloom Haat orders ahead, so ready items never run out. Replaces the earlier stock and made-to-order rules. |
| Customisations | Always built to order, with extra time. |
| Blouse stitching | Done by the weaver. |
| Ready and shipping | The weaver or manager marks the order ready; a support agent starts packing and shipping. |

### Claude's choices filling gaps, for my review

- "Support agent" means the Human Customer Support Executive.
- Orders without customisation ship with no manual step.
- A mixed order ships as one parcel when everything is ready.
- After the start, each shipping step takes one minute.
- Evidence is labelled "Provided by the maker" or "Sample data", never "Verified".
- Earnings are sample data only.

## 14 Dec 2026: support agent and evidence labels

### My decisions

| Topic | Decision |
| --- | --- |
| Who starts packing and shipping | The AI Customer Support Agent, not a human. Corrects the earlier assumption. |
| Mixed orders | Ship as one parcel. |
| Shipping steps | One minute each. |
| Weaver proof labels | None. Treated like any other item in stock. |
| Weaver earnings | Sample figures only. |

## 14 Dec 2026: after the PRD-05 review

### My decisions

| Topic | Decision |
| --- | --- |
| Tiers | Add Platinum after ₹1,00,000. Each Platinum member gets one premium hand-chosen gift worth ₹15,000 on Diwali. |
| Delivery | Free, one option. |
| Editable content | Articles are editable. FAQs are fixed. |
| Campaign reports | Real orders, discounts and points only. |
| Member-only items | Marked on the product; others cannot see or buy them. |
| Messages | All go to the single Mail Outbox. |
| Points | Added on delivery. No points on discounted products. |

### Claude's choices filling gaps, for my review

- Silver at joining, Gold at ₹25,000, 1 point per ₹100 worth ₹1, 12-month expiry: as suggested.
- "No points on discounted products" means they neither earn nor use points. They still count towards the tier.
- Lookbooks stay fixed until decided.
- The Diwali gift is a free order chosen by the Marketing Manager.
- Permission table in PRD-05.

## 14 Dec 2026: loyalty year and lookbooks

### My decisions

| Topic | Decision |
| --- | --- |
| Lookbooks | The manager can edit them. |
| Discounted products | Neither earn nor use points. Confirmed. |
| Tier spend | Counted within a calendar year; status resets if the spend is not there. |
| Other loyalty values | Accepted as suggested. |

### Claude's choices filling gaps, for my review

- Every member returns to Silver on 1 January; unexpired points stay.
- The Diwali gift goes to members who have reached Platinum that year by Diwali.

## 14 Dec 2026: Platinum gift timing

### My decisions

| Topic | Decision |
| --- | --- |
| Gift timing | Gift as soon as they qualify, for those qualifying after Diwali. Still once a year. |

## 14 Dec 2026: after the PRD-06 review

### My decisions

| Topic | Decision |
| --- | --- |
| Cancellation | Uncustomised: in the 10 minutes before packing. Customised: cannot be cancelled. |
| Returns | 7 days; customised items only for damage, defects or the wrong item. |
| Exchanges | Same product only. |
| Delays and failed deliveries | Out of this build. |
| Support chat | Google Gemini; 20 guest messages a day. |
| AI actions | The AI can cancel within the rules. Only a human can process a refund. |
| Priority and Diwali gift | Payment, safety and legal complaints are high priority. The gift can be replaced, not refunded. |

### Claude's choices filling gaps, for my review

- "Human" for refunds means the Human Finance Manager.
- The 10-minute wait is a setting, so it can be shortened for a demo.

## 14 Dec 2026: after the PRD-07 review

### My decisions

| Topic | Decision |
| --- | --- |
| Cash on delivery | Not a payment option. |
| Payment results | Success and failure only. |
| Returns | Pickup and receipt move automatically; the refund then waits for the Finance Manager. |
| Tax | 18% GST. |

### Claude's choices filling gaps, for my review

- Damaged or wrong items are refunded in full, including customisation.

## 14 Dec 2026: after the PRD-08 review

### My decisions

| Topic | Decision |
| --- | --- |
| Artisan report | Jobs assigned, ready and overdue. Stages and delivery performance shown as placeholders. |
| Sample data | Sample orders for the last 60 days. |
| Diwali gifts | Outside sales and order counts; value shown separately. |
| Reporting period and sales measures | Accepted as proposed. |
| Visitor funnel | Our own table, built last. Add GA4 later. |

## 14 Dec 2026: consistency review of all PRDs

### My decisions

| Topic | Decision |
| --- | --- |
| Bulk upload | Products pass a sanity check and go live immediately. |
| Complaints | All go to Human Support first; the Finance Manager informs Support. |
| Account deletion | Deactivation only; tell the user data is deleted after 7 years. Replaces the archive tables. |
| Try-on | Only the handloom; no stitching or blouse. |
| AI provider | Gemini for everything. |
| Premium AI | Signed-in users only, 20 messages a day. |
| Delivery area | All locations. "Use my location" pre-fills editable address fields. |
| Access Administrator | One only; a backend database engineer resolves problems. |
| Build order | I give one item at a time. |
| Small fixes and brief differences | Accepted. |

### Claude's choices filling gaps, for my review

- Passport evidence and passport details are optional and never block publishing.
- Support chat is not a premium feature, so guests keep it.
- The Access Administrator has no in-app password reset.
- "Use my location" uses the free OpenStreetMap lookup.
- Still open: one set of measurements per cart line.

## 14 Dec 2026: evidence, AI access, resets and retention

### My decisions

| Topic | Decision |
| --- | --- |
| Craft evidence | Removed completely. |
| Measurements | One set per cart line. Confirmed. |
| AI access | Everything AI is premium. Guests are sent to log in to chat. |
| Internal password reset | None self-service. Users go to the administrator; the administrator goes to the database engineer. |
| Retention | 8 years. |

### Claude's choices filling gaps, for my review

- Support chat shares the 20-a-day limit with the stylist and image search. Confirmed.
- The administrator resets a staff password by sending a set-password link to the Mail Outbox. Confirmed.
- AI weave stories and review summaries stay visible to guests. Confirmed.
- Complaint photos in support are unaffected by removing craft evidence.

## 14 Dec 2026: second review findings

### My decisions

| Topic | Decision |
| --- | --- |
| Mixed orders | Add 10 minutes. |
| Passport | Dimensions included. |
| AI failure | Show that AI is not available. |
| Mail Outbox detail | Out of scope; it is a simulation. |
| Production due dates | 15 days standard, 30 days custom. |
| Points | Rounded to the rupee, no redemption limit, expired points unavailable. |
| Diwali gift | A ₹15,000 coupon valid until 31 December. Replaces the chosen gift. |
| Exchanges | New orders, adjusted against the original amount. |
| Shipping fallback | Automatic at end of day. |
| Zero-value orders | Regular orders. |
| Visitor session | Industry standard. |
| Settings | Finance Manager for GST and financial items; Human Support for the rest. |
| PRDs | Final. |

### Claude's choices filling gaps, for my review

- Adulthood is checked by date of birth at registration, not from a photo.
- "Standard" due date of 15 days applies to stitching on a standard product.
- Coupon rules: after discounts, usable across orders, earns no points, no cash value.
- Loyalty thresholds and the Diwali date stay with the Marketing Manager.
- A visitor session ends after 30 minutes of inactivity. End of day is 23:59 IST.

## 14 Dec 2026: due dates and coupon

### My decisions

| Topic | Decision |
| --- | --- |
| Production due date | The promised delivery date. Replaces 15 and 30 days. |
| Coupon validity | Until 31 December, with at least 30 days. |
| Coupon and discounts | Never both on the same item. |
| Settings, loyalty ownership and visitor sessions | Accepted as proposed. |

## 14 Dec 2026: architecture draft

### Claude's suggestions, not yet decided

- Supabase for the database, file storage and the one-minute timer; Vercel for the app. Vercel's free plan runs scheduled jobs only once a day.
- Better Auth, set up twice so shopper and internal accounts stay separate.
- Order pages also advance due shipping steps, in case the timer is late.
- Architecture choices are listed in section 16 of `engineering/Architecture.md`.

## 15 Dec 2026: architecture review

### My decisions

| Topic | Decision |
| --- | --- |
| Blouse stitching | Keep ₹799 or 10%, whichever is higher. No separate flat price for the evaluation. |
| Demo data | 100 products, 10 weavers and historical data to show in the demo. |
| Chats | Keep them. |
| Checkout attempts | Every order has one. |
| GST | Keep the rate as a setting. |
| Saved AI text | Add tables for the weave story and review summary. |
| Build priority | Bulk upload is priority 0. Custom colour ordering is priority 1 for now. Marking work ready and shipping are both priority 1. The stylist comes after wishlist and reviews. |
| Architecture scope | Limited to the agreed PRDs. |
| Refunds | Always to the payment method used; coupon value goes back to the coupon. |

## 15 Dec 2026: architecture confirmed

### My decisions

| Topic | Decision |
| --- | --- |
| Architecture | `engineering/Architecture.md` and its recommendations are final. |
| Stack | Supabase and Better Auth accepted. |
| Email reuse | An email with an active or deactivated account cannot register again. The user is told the account exists and its state. Replaces the new-empty-account rule in PRD-02. |
| Colour preview | An AI call when the product does not exist in that colour. |
| Gift coupon | Can pay stitching and colour charges on items without a discount. |
| Refunded coupon value | Keeps its original expiry. |
| Documents | Architecture documents live in `engineering/`. |
| Commits | I make them. |

### Claude's choices filling gaps, for my review

- The AI colour preview shares the 20-a-day AI limit. Replaced in part below: previews are not saved or reused.
- Sign-in and password reset messages still hide whether an account exists; only registration says so.

## 15 Dec 2026: reactivation and previews

### My decisions

| Topic | Decision |
| --- | --- |
| Reactivation | Out of scope for now, as too complex for this build. Replaces the earlier choice that the AI Customer Support Agent does it. |
| Colour previews | Not saved. |
| Preview disclaimer | Say that AI renders are only to give an idea and may not be accurate. |

### Claude's choices filling gaps, for my review

- A preview is generated only when the shopper presses the button, since each one uses the daily limit.

## 15 Dec 2026: sign-up and deactivation messages

### My decisions

| Topic | Decision |
| --- | --- |
| Deactivation message | Say that the same email cannot be used to register again. |
| Existing email at sign-up | Say the email exists and cannot be used again. No attempt tracking or email check for now. Replaces showing whether the account is active or deactivated. |

## 15 Dec 2026: design and coding practices review

### My decisions

| Topic | Decision |
| --- | --- |
| One place for each fact | Keep each piece of information in one document and remove repeats. |
| Commits | Claude commits nothing. |
| Gift wrapping | No price. Record the choice. |
| GST | Worked out after discounts, not reduced by points or coupons, rounded to the nearest rupee. |
| Test-driven development | Not used for this build. |

### Claude's choices filling gaps, for my review

- The gift message and hidden-price choice are stored too, since PRD-01 [102] asks for them.
- GST is calculated on the order total and then shared across lines.

## 15 Dec 2026: database tables

### My decisions

| Topic | Decision |
| --- | --- |
| Table creation | Create all tables in the first migration. Change them later only if absolutely needed. Replaces adding each table with its first feature. |

### Claude's choices filling gaps, for my review

- Columns added beyond the design, so they are not needed later: order and ticket numbers people can read; sign-in failure count and lock time; product craft, type, specifications and stitching options; weave, state, fabric and weaver name on each order item.
- Sign-in columns are called `email` and `name`, as the sign-in library expects.
- Row level security is on for every table, so Supabase's Data API stays closed even if switched on.
- The database refuses changes to the audit log.

## 15 Dec 2026: blouses

### My decisions

| Topic | Decision |
| --- | --- |
| Blouses | A blouse can be a product of its own, treated like a saree, with its own sizes, specifications and attributes. |
| Blouse attributes | Neckline, sleeve style, back style, lining and closure. |
| Offer coverage | Separate `offer_product` and `offer_collection` tables, so the database checks the links. |

### Claude's choices filling gaps, for my review

- Each size of a product can store its measurements, so the page can show what a size means.

## 15 Dec 2026: homepage

### My decisions

| Topic | Decision |
| --- | --- |
| Content source | Nothing shopper-facing is written in components. All text, links, pictures and ordering come from the database, each stored once and reused. Wireframes only show how to present content. |
| Build scope | Build the whole homepage in one go with starter data in the tables. Manager screens are built next, and edits are tested end to end then. |
| Live updates | A change shows on the next page load, including in a new browser. Revision tracking and server-sent events are out of scope for this build. |
| UI text | Keep the simplest option: one table of text by key, English only. |
| Hero | Three stories (Inspire, Discover, Connect), timed rotation, two actions. The page design decides this; the brand guide covers style only. All 20 hero rows are published: there is no draft state. |
| Unbuilt pages | Links to pages that do not exist yet stay as they are, so a 404 shows what is still to build. |
| Newsletter | An email goes into its own table. Nothing else is linked and nothing is sent in this build. |
| Map | Use the outline file I supplied (`public/maps/india-outline.svg`, adapted from Datameet and Highcharts, CC BY 2.5 India, marked "illustrative only"). It is an outline without state shapes, so each state has a marker; the state list stays as the accessible equivalent. I have not checked the outline against the Survey of India. |
| Icons and portrait | Use the icon set and the Pramila Meher portrait I supplied. The portrait is her first portfolio picture. |
| Menu pictures, scrolling header, 404 | Add all three. Every page is rendered on request so a menu edit shows on the next load, including the 404 page. |
| Roles | PRD-02 to PRD-05 decide who may edit what. No new permissions are invented for the homepage. |

### Claude's choices filling gaps, for my review

- Weave, fabric, state, region, occasion and colour stay as text on products. A `taxonomy_term` row, matched by kind and exact name, holds the shared wording and picture. Real foreign keys would have meant changing the catalogue import.
- Hero story types were assigned by reading the images and their text: 11 Inspire, 7 Discover, 2 Connect (`data/heroes/hero-campaigns.csv`, column `story_type`).
- A first visit opens on the brand slide ("Woven by hand, rooted in place."). A cookie `hh_visited` marks a returning visitor. Later visits rotate the three stories by day (India time).
- The starter descriptions in `data/content/terms.json` are my wording for review. Nothing about a real maker is claimed.
- Marker positions come from each state's weaving centre (`data/content/map.json`) placed by a straight scale onto the outline; they say "around here", not exact location. Menu pictures reuse hero pictures until you supply others.
- The product card has no wishlist or quick view yet; both need features that are not built.

## 15 Dec 2026: cart

### My decisions

| Topic | Decision |
| --- | --- |
| Sign-in for the cart | Build the cart now with a stand-in for sign-in. Real sign-in is a later item. |

### Claude's choices filling gaps, for my review

- The stand-in (`src/lib/session.ts`) gives everyone one shared demo shopper, and only when `ALLOW_DEMO_SHOPPER=1` is set in a local env file. Without it (the live site) guests are sent to a placeholder `/login`, so no two visitors share a bag. Replace `getShopperId` when sign-in is built.
- One line holds up to 10 units. It is a typing-mistake guard, not a stock count.
- A line keeps its blouse choices and custom colour. Measurements are saved when the measurements item is built; the cart page does not ask for them yet.
- Not in this build, from the cart wireframe: edit dialog, undo, saved items, suggestions, stylist entry, live two-tab updates. Checkout is shown disabled.
- The cart shows the saved base price against today's price and warns when they differ.

## 15 Dec 2026: checkout

### My decisions

| Topic | Decision |
| --- | --- |
| Approach | Build checkout the same way as the cart: one item, sign-in still stubbed. |

### Claude's choices filling gaps, for my review

- Measurements are asked for at checkout, one set for each stitched cart line, and frozen on the order item. The cart does not hold them yet, so two lines of the same saree with the same blouse choices but different measurements are not possible (they merge into one line). A saved-profile picker is not built.
- A sleeveless blouse is not asked for sleeve length or upper arm. The short hints beside each measurement are my wording.
- Checkout is one page, not steps: address, measurements, gifting, payment, with the summary beside it.
- Paying first freezes the reviewed price as a checkout attempt, then takes the payment. If the bag, a price, or the GST setting changed in between, the shopper is asked to review again and nothing is charged. A failed payment is recorded and the bag stays. Each payment try has its own reference; the same reference never pays twice.
- The simulator asks the shopper to pick "Payment succeeds" or "Payment fails". No card or bank details are collected.
- GST is a setting `tax.gstBps` (1800). The included tax is the order total x 18/118 to the nearest rupee, then shared across lines.
- Order numbers read `HH-000123` and invoices `INV-2026-000123`, both from the order's own number.
- The invoice is a web page (use Print to save a PDF). It reads only its own saved copy and is always priced, even when gift packaging hides prices.
- The Mail Outbox gets one `order-confirmation` message per order. The Mail Outbox screen at `/internal/mail` reads it (built 18 Dec 2026).
- Not in this build: offers, codes, points, gift coupons, "Use my location", production jobs and the packing timer (orders stay "Order placed"), the order history list, PDF invoices, live updates.

## 15 Dec 2026: sign-in and My Account

### My decisions

| Topic | Decision |
| --- | --- |
| Scope | Build the Login and My Account wireframes (`brand/wireframes/`): sign in, return to where the shopper was, sign out, create account, password reset, and the first My Account slice (details, password change, close account). |

### Claude's choices filling gaps, for my review

- Real sign-in replaces the demo shopper. `getShopperId` now reads the Better Auth session and also checks the account is active and the session is under 30 days old. `ALLOW_DEMO_SHOPPER` is gone; the browser tests make a fresh shopper through the Create account form.
- There is no public `/api/auth` route. Forms post to server actions, which call Better Auth. This is how the ten-failure pause and the identical failure message are enforced.
- Every sign-in failure reads the same: wrong password, unknown email, closed account and paused account. The message also says that ten failures pause sign-in for 15 minutes, so the pause itself gives nothing away.
- The ten-failure pause is a count on the shopper row (`failed_sign_in_count`, `locked_until`). While paused the password is not checked. A successful sign-in or a password reset clears it.
- The password list of "common passwords" is a short built-in list of about 70 (`src/modules/auth/rules.ts`), plus the rule against one repeated character. A bigger list can replace it later.
- Reset links are my own single-use tokens, not Better Auth's: only a fingerprint (SHA-256) is stored, the link goes only to `mail_message` (the Mail Outbox), it expires after 30 minutes, a new request cancels older links, and use is gated by one delete so two simultaneous uses cannot both win. Using a link sets the password, ends all sessions and clears any pause. The Mail Outbox screen at `/internal/mail` reads these messages (built 18 Dec 2026).
- Changing a password uses Better Auth, asks for the current password and ends other sessions. A wrong current password is not counted towards the pause.
- Closing an account re-asks the password and a tick-box, locks the shopper row, refuses while an order is placed, packed or shipped, or a return or refund is open, then sets DEACTIVATED, the erase-after date (setting `privacy.eraseAfterYears`, 8) and removes sessions. Nothing is erased.
- After a successful password change the confirmation arrives with a redirect (`/account?notice=password`) because the renewed cookie remounts the form and would lose a message held inside it.
- Where a shopper may be sent after signing in is limited to a list of routes (`safeReturnPath`); anything else goes to My Account. The sign-in page asks nothing of a guest who is already signed in.
- The date of birth must be a real date after 1900 and not in the future (India date). No age limit at sign-up; the 18+ check stays with try-on.
- The wireframe's full-height editorial picture is not built: the guide says to use a form-only layout when the approved artwork is absent, and none is supplied. Please supply it (or tell me which published product to use) when you want it.
- Not in this slice, from the My Account wireframe: addresses, saved measurements, preferences and consents, order history list, wishlist, points and tiers, support tickets, reviews.
- Known limits: sign-in answers can differ slightly in time for an unknown email (no timing equaliser); the browser Back button may briefly show a cached private page, but any action or reload finds no session.
- New dependency: `better-auth` (the stack already names it). It supplies the password hashing (scrypt, salted), sessions in our tables and cookie handling.

### 15 Dec 2026: editorial picture on sign-in pages (follow-up)

- The picture beside sign in, create account and password recovery comes from the placement slot `auth.editorial` (`targetType` product, `targetRef` a product code). It starts as `HH-SAR-001` in `data/content/home.json`. Nothing in code names the product or an image path.
- The picture is the product's cover (front) image. The name, weave, state and weaver (linked to the weaver's page) are read from the product each time. A placement whose product is missing, unpublished, member-only or without a picture is skipped; with no usable placement, the form shows alone as before.
- The Marketing & Loyalty Manager owns this placement. There is no staff screen yet, so until staff pages exist it is changed in the `placement` table (set `active` false or change `target_ref`).
- Layout follows the wireframe: 49/51 split above 820px; a shallow strip (120–205px) above the form below it, where the state/weave line is hidden and the name and weaver stay.
- Difference from the wireframe: it hides the site header and footer on these pages. I kept them so shoppers can still browse and the account link stays in view. Say if you want the full-screen version (it needs these pages in their own layout group).
- `scripts/generate-zoom57.cjs` is excluded from lint, and `src/modules/media/image-processor.ts` from the "no hex colours" test, as you asked.

## 16 Dec 2026: staff sign-in and access management

### My decisions

| Topic | Decision |
| --- | --- |
| First administrator | A fictional name and email. The password is generated into the ignored env file. |
| Scope | Build all five components of the access management build guide in one go. |

### Claude's suggestions, not yet decided

- Custom roles cannot hold refund processing or either settings permission, because PRD-02 J10 and PRD-07 keep those with named roles. The wireframe offered them.
- `npm run staff:mail` shows a staff set-password message in development. It was a stand-in; the Mail Outbox screen at `/internal/mail` now exists (18 Dec 2026), and the script remains only as a development shortcut.
- Assigning the Artisan / Weaver role does not yet link the login to a weaver profile; that belongs with artisan management.

### Internal addresses (my decision, 16 Dec 2026)

- Internal sign-in is at `/internal`. Any address under it takes a signed-out visitor there.
- After sign-in, each person goes to their own home page, whatever address they started from. This replaces the return-to-page rule in the staff sign-in build guide.
- A signed-in person goes to the page they ask for, if it exists.

Claude's suggestions, not yet decided: the emailed set-password link opens without signing in; a signed-in person asking for an address that does not exist goes to their home page; a real page their role does not allow still says "Access denied" (PRD-02 J05).

## 16 Dec 2026: catalog management, Component 1

### Claude's suggestions, not yet decided

- A new `catalog.price.view` permission, held by the Catalog Manager and Marketing. The Artisan & Weaver Manager views products without base prices (PRD-03 section 2).
- Marketing and the Artisan & Weaver Manager now hold `catalog.view` (PRD-03 section 2).
- Status "Withdrawn" on screen is `UNPUBLISHED` in the database.
- The sidebar lists only the screens that exist. Categories, Collections and Variants & prices appear as each is built.

## 16 Dec 2026: catalog management, Component 2

### My decisions

| Topic | Decision |
| --- | --- |
| Category and collection states | None for now (no Draft, Published or Withdrawn). Creating one makes it live at once. This overrides the publish and withdraw row of PRD-03 section 2. |
| New category | The admin must add at least one product before clicking create. |

### Claude's suggestions, not yet decided

- "Add a product" means moving an existing published product into the new category. Creating a new product comes with the product editor.
- A new collection may be empty; an empty one is left out of the store menu.
- A new `catalog.collection.view` permission for the Catalog Manager and Marketing, so the Artisan & Weaver Manager does not see these screens.
- Inside a collection, the store's "featured" sort follows the order set on screen.
- Renaming or moving a category keeps its page address.

## 16 Dec 2026: catalog management, Component 3

### Claude's suggestions, not yet decided

- The chosen cover is a new `product_image.is_cover` column. With none chosen, the first photo is the cover.
- A draft's code is `HH-NEW-` and six random characters. It does not change later, and neither does the page address.
- Staff photos are at least 640×800 pixels and at most 4 MB, to stay within the hosting limit for one request.
- A new photo is saved as soon as it uploads; other changes wait for Save.
- Removing a photo keeps its files, because past orders may show them.

## 16 Dec 2026: catalog management, Component 4

### Claude's suggestions, not yet decided

- A saved SKU keeps its code, colour and size. To correct one, remove it and add another.
- A removed SKU is deleted if no bag or order uses it; otherwise it is retired and can be restored.
- Photos of a retired SKU pass to another SKU of the same colour, or to the whole product.
- Each SKU can have one photo of its own, chosen on its row.
- Changing a price needs the price permission; changing the list of SKUs needs the variants permission.

## 16 Dec 2026: catalog management, Component 5

### Claude's suggestions, not yet decided

- Each stitched addition to the bag is its own line, so two people's measurements stay apart. Measurements are still asked at checkout.
- A bag line is flagged for review when a blouse choice it holds is withdrawn, or a new kind of choice is added.
- A shade from the colour picker or a photo is saved as its code, such as #c81020. The photo is read in the browser and never uploaded.
- Blouse stitching needs the product type "saree" and at least one design, neckline, sleeve and lining.

## 16 Dec 2026: catalog management, Component 6

### Claude's suggestions, not yet decided

- Publish and Withdraw sit in the product editor. Unsaved changes must be saved first.
- Withdrawing asks for confirmation. Republishing keeps the first publication date, so an old piece does not return as a new arrival.

## 16 Dec 2026: weaver management, Component 1

### Claude's suggestions, not yet decided

- A maker added on screen gets a code `WV-NEW-` and six random characters, so a later catalogue import cannot overwrite it.
- State is chosen from a list, so the directory filter does not split one state into two spellings.
- A new maker appears in the public weaver directory at once, with no pieces.
- An Artisan & Weaver Manager now lands on Artisans & weavers, not Products.
- A login link can be changed or removed by the Access Administrator, to correct a mistake. Removing the Artisan / Weaver role keeps the link but grants nothing.

## 16 Dec 2026: weaver management, Component 2

### Claude's suggestions, not yet decided

- A maker's page address stays the same when the name changes.
- A portfolio holds up to 20 photos, under the same size rules as product photos.
- A new photo is saved as soon as it uploads; captions, order and removal wait for Save.
- Removing a photo keeps its files in storage.
- After a clash, the editor keeps what they typed, sees what the other person saved, and chooses.

## 16 Dec 2026: marketing and loyalty management

### My decisions

| Topic | Decision |
| --- | --- |
| Scope | Build all seven parts of the marketing build guide in one go. |
| Campaigns | Live as soon as created: no drafts, dates, scheduling, pause or resume. This overrides PRD-05 J02 (build guide section 3). |

### Claude's suggestions, not yet decided

- Existing campaigns that were visible stay live with no end date; paused, expired or future ones became inactive.
- A deactivated or deleted campaign keeps its links, so its content and offers never become independent by themselves.
- A campaign's audience also limits who may use its offers.
- Banner artwork is chosen from the pictures already used for banners. No upload.
- Featured collections show under the homepage hero, and only when there is one.
- Members see member-only pieces in the product list and search. Homepage sections stay public for everyone.
- A published offer can be taken offline but not deleted.

## 16 Dec 2026: weaver management, Component 3

### Claude's suggestions, not yet decided

- A maker credit can be changed to another maker but not removed.
- A piece keeps its own state of origin, even when the maker's state differs. The dialog says so.
- A homepage slide showing the piece moves its maker link; the slide's wording is left as it is.
- The craft passport is now saved on the order line at checkout. Older orders show only maker, weave and state.

## 16 Dec 2026: weaver management, Component 4

### Claude's suggestions, not yet decided

- A job is named from its order and line, for example JOB-123-1. No new column.
- A response can be written or changed only while the job is open. The customer does not see it.
- Who wrote a response is read from the audit log.
- Special instructions (PRD-01) are not collected by the shop yet; the job shows them if a line has them.

## 16 Dec 2026: weaver management, Component 5

### Claude's suggestions, not yet decided

- An order with only made-to-order pieces starts packing as soon as the last one is ready (before, it waited 10 minutes).
- A mixed order keeps its wait even if its ready piece has been cancelled.
- The 23:59 IST recovery is recorded as the system, not the AI agent.
- Ready cannot be undone.
- The development timer calls the work directly; only production needs the protected route.

## 16 Dec 2026: weaver management, Component 6

### Claude's suggestions, not yet decided

- A new permission, "View own earnings", held by the Artisan / Weaver role only.
- No rule for working out amounts, so nothing is added automatically. `npm run demo:earnings` adds fixed made-up amounts to finished jobs, in development only.
- Completed work is a count with a link to "My work", beside the payment history.


## 16 Dec 2026: catalog management, Component 7

### Claude's suggestions, not yet decided

- Bulk upload stays the owner's script. Re-importing still overwrites what the files hold (names, prices, categories, collections, personalisation) and removes photos staff added. It never renames a code, SKU or page address, and a withdrawn product stays withdrawn.
- A SKU already stored is shown and saved as it is. Only newly typed SKUs are upper-cased and checked for shape.
- Any change made by an import raises the product's version, so an editor left open cannot save over it.

## 16 Dec 2026: full review on 17 Dec 2026

### My decisions

- On 17 Dec 2026 we do a full review and fixing pass through all components.
- The crowded header menu is fixed as part of that review, not now.

### Open items for that review (Claude's list, not yet decided)

- Header: "New Arrivals", "Ethnic Wear" and "Our Weavers" wrap onto two lines at 1280 and 1440 px, and "Ask a stylist" at 1440 px. Nine menu entries are too many for one row; one option is to move Membership and Offers to the footer.
- Header: from 1024 to 1279 px the Menu button lists only top-level links, without the drop-down columns.
- `npm run lint` fails: 14 errors in the scripts under `data/catalog`, and one warning in `src/modules/catalog/import/validate.ts`.
- Integration tests: filter terms are missing for some catalogue values (including "Ladakh Pashmina"), and the sign-in test file times out in setup unless given a longer limit.
- No decision needed on re-import overwriting staff changes: in the artisan management session I said the data will not be imported again.

## 16 Dec 2026: customer support, Component 1 (human support queue)

### Claude's suggestions, not yet decided

- The queue is at `/internal/support/tickets`, open tickets by default, high priority first and then the longest waiting.
- Only the owner of a ticket can reply, ask for information or add a note. There is no release or reassign yet.
- A reopened ticket loses its owner and returns to the queue.
- The message asking for information does not repeat the question; the shopper reads it in the ticket.
- Attachments are sent through the server after a permission check, with no shared link.
- Resolving, Finance consultation, refund requests, the all-orders view and settings are later components.

## 16 Dec 2026: customer support, Component 2 (help, chat and tickets)

### Claude's suggestions, not yet decided

- Following PRD-09 (and the support build guide) over Architecture.md: a chat without a ticket is not saved. The browser holds it, signed by the server, and it can be continued for 60 minutes. Creating a ticket saves its last 20 messages.
- Email addresses and numbers of 10 or more digits are removed from chat text before the AI or the ticket sees it.
- An answer with a link, or an order number or rupee amount that is not in the shopper's records, is replaced by a handoff and costs no allowance.
- A shopper's reply can carry one photo or PDF; a ticket holds at most 5 files.
- Chats saved before this change are left in the database, as PRD-09 asks. They are for review.
- Not done from PRD-09: provider retention is not verified (GOV-04, DATA-04), and there is no AI pause switch (OPS-02).

## 16 Dec 2026: customer support, Component 3 (orders and aftercare)

### Claude's suggestions, not yet decided

- A return waits for a Human Support executive when it is late or for a made-to-order piece. Others are still picked up and accepted automatically. PRD-06 does not define "unclear evidence", so this is my reading.
- After seven days only damage, a defect or the wrong item can be claimed, with no upper time limit; the executive decides.
- A held return opens a ticket. Declining needs a reason the customer reads in that ticket. A declined line cannot be asked for again.
- The staff order pages are read only, apart from that decision.
- The chat links to the order page, where cancelling and returning are confirmed. The AI itself changes nothing.

## 16 Dec 2026: customer support, Component 4 (Finance coordination)

Claude's suggestions, not yet decided:

- A payment question is its own record (`payment_question`), one unanswered question per ticket. Finance answers once, confirmed or not, with a reason. The ticket stays with the executive.
- Finance gets its own small workspace, "Payment questions". It shows the order, its payment attempts, the question, and the ticket's category, priority and subject, but never the chat or the messages.
- A support refund request is per order line. The server works out the amount; the executive gives only the reason. It is allowed only for a cancelled line or an accepted refund return.
- If a live request already covers the line, support adds nothing and the ticket number is attached to it. A declined one can be raised again.
- The Refunds tab for support is read only. Approving and paying refunds belongs to Finance Management (PRD-07) and is not built here.
- Fix found on the way: a replacement order's lines hold the money as exchange credit, so cancelling or returning one now refunds that amount instead of nothing.

## 16 Dec 2026: customer support, Component 5 (resolution and settings)

Claude's suggestions, not yet decided:

- A ticket cannot be resolved while, on the ticket or its order, any of these is open: a payment question, an information request, a return, an undelivered replacement or an undecided refund.
- If the customer never answers an information request, the ticket stays open. There is no automatic closing.
- Each reopening starts a new round, rated separately.
- The packing wait cannot be set below 10 minutes on the screen, following PRD-06. This replaces the earlier suggestion that it can be shortened for a demo.
- Orders store the packing wait and shipping step they were bought under. Older orders use the standard 10 minutes and 1 minute.
- The shipping step setting does not change return pickup and receipt, which stay one minute each.
- The try-on limit can be set now but has no effect until virtual try-on is built.

## 16 Dec 2026: finance management, Component 1 (workspace and refund queue)

Claude's suggestions, not yet decided:

- The Finance Manager has two new read-only permissions, `payment.record.view` and `invoice.view`. No custom role can hold them.
- A refund request is quoted as `RF-` and the first eight characters of its ID. Support and the shopper do not show it yet.
- The queue lists the longest waiting first. The status counts follow the search, not the status filter.
- Finance sees the customer's name, not the email. Addresses appear only on the invoice, as issued.
- Finance can open return photos only for returns that have a refund request.
- "Payment questions" is renamed "Payment enquiries", following the finance build guide.
- Financial settings has no tab until it is built (Component 6).

## 16 Dec 2026: finance management, Component 2 (payment verification and invoices)

Claude's suggestions, not yet decided:

- A successful payment shows as Verified only when it has an order and an invoice and all three amounts agree. Otherwise it is a Mismatch, with the reason. This is worked out when the page is read, not stored.
- A payment reference sent again for a different payment is refused and flagged on the original payment.
- The AI Finance Agent is recorded on the order for verifying a payment and issuing the invoice. It runs inside checkout; no AI model is called.
- An exchange replacement order gets a ₹0 invoice showing the exchange credit. Replacement orders made before this change have none.

## 16 Dec 2026: finance management, Component 3 (payment enquiries)

Claude's suggestions, not yet decided:

- An enquiry shows the customer's name, who asked and who answered, each payment's check result and the amount paid. It never shows the chat or messages.
- Unanswered enquiries are listed first, the longest waiting at the top; then answered ones, newest first. Ten to a page.
- Exceptions found by the AI Finance Agent (mismatched or flagged payments) stay on Payment attempts. They do not create an enquiry, because an enquiry belongs to a support ticket.

## 16 Dec 2026: finance management, Component 4 (refund preparation)

Claude's suggestions, not yet decided:

- The AI Finance Agent prepares a request in the same step that creates it, and the status becomes Pending review. The customer and Support see that status. No AI model is called.
- The request's amount is the money going back to the payment method. The gift coupon share and points are recorded on its lines and shown separately.
- Amounts come from the per-unit values saved at checkout. A request that does not add up stays Requested, with the reason shown to Finance.
- Of two waiting requests for the same unit, the earlier one holds it.
- To build in Component 5: a cancelled replacement order does not yet give back the gift coupon share of the piece it replaced.

## 16 Dec 2026: finance management, Component 5 (decision and processing)

Claude's suggestions, not yet decided:

- The payment simulator (success or failure) sits on the refund case and is used by the Finance Manager. It has its own heading and is not a separate permission.
- A failed payout returns the request to Pending review, so the amount is no longer reserved and a manager approves it again. Each try has its own reference.
- Approval needs a private note, as declining and asking Support do. The customer's messages never include it.
- One question to Customer Support can be open at a time. It also appears as an internal note on the support ticket, and support staff answer it on their Refunds page.
- Declining closes the linked return, so it does not block account deletion. No money moves.
- The customer is mailed when a refund is approved, completed or declined, and not when a payout fails.
- A cancelled or refunded replacement gives back the points and gift coupon value of the piece it replaced (the gap noted under Component 4 is closed).

## 16 Dec 2026: finance management, Component 6 (financial settings)

Claude's suggestions, not yet decided:

- Allowed values: GST 0 to 40% and each percentage 0 to 100%, with up to two decimals; the smallest stitching charge ₹0 to ₹10,000 in whole rupees.
- A shopper whose checkout was reviewed before a change is shown the new figures before paying.
- Changes are kept in the audit log. The screen does not list past changes.

## 17 Dec 2026: full review

Claude's suggestions, not yet decided:

- The header keeps the seven entries of the homepage build guide in one row, with smaller text below 1440 px. Membership and Offers are under "More".
- Wishlist, Ask a stylist and Our story were hidden until built (`src/config/navigation.ts`), including the stylist band on the homepage. Wishlist and the stylist are now built; Our story was dropped on 17 Dec 2026 (see the end of this file). The header's Search opens the catalogue.
- "Sarees" opens its category. Ethnic wear, Categories, Collections and Fabrics are simple pages of links into the catalogue; Ethnic wear is every category except sarees.
- The catalogue's `.cjs` authoring scripts are exempt from the lint rule against `require`.

## 17 Dec 2026: test data cleanup

### My decisions

- Delete test customers and any other test data I did not provide.
- Delete the sample offers, campaign, stories and lookbooks.

## 17 Dec 2026: business analytics, Component 1 (access, reporting period and overview)

Claude's suggestions, not yet decided:

- An exchange replacement counts as a confirmed order worth ₹0 in booked sales, so the original sale is not counted twice.
- Net collections count only successful payments that match their order and invoice.
- Each headline figure opens its own page of daily figures, not a pop-up, so the server checks the permission again.
- A custom period can be up to 366 days. Unusable dates show the last 30 days with a message.
- Top products and the payment-method mix, from the wireframe, are on the overview.
- Sample data (`npm run demo:analytics`) has orders, refunds and tickets, removable with `-- --remove`. Sample visits come with the funnel.

## 17 Dec 2026: business analytics, Component 2 (sales and orders)

Claude's suggestions, not yet decided:

- Cancellations count on the day they were made. Cancelled value is the money that had been booked for those lines.
- Fulfilment status is shown as it stood at the end of the period, from the recorded shipping steps.
- An order with only some lines cancelled stays in its shipping status and is shown as partly cancelled.
- Moving between the report tabs keeps the chosen dates.

## 17 Dec 2026: business analytics, Component 3 (products and crafts)

Claude's suggestions, not yet decided:

- Checkout now saves the product's category with each order line. Orders placed before this show "Not recorded".
- Exchange replacements are left out. Pieces cancelled later stay, as they were booked.
- A renamed product stays one row, under the name it was last sold with.
- Ten products to a page.

## 17 Dec 2026: business analytics, Component 5 (artisan production)

Claude's suggestions, not yet decided:

- The report covers jobs assigned in the chosen dates. An older job that is still overdue shows only when the dates include the day it was assigned.
- Every weaver is listed, including those with no jobs.
- Cancelled orders are left out, as in the production queue.

## 17 Dec 2026: business analytics, Component 8 (payments and refunds)

Claude's suggestions, not yet decided:

- "Disputed payments" are the payment enquiries Support raises with Finance, at the order total.
- Successful payments that do not match their order and invoice are listed as exceptions and not counted as collected.
- A refund's state at the period close is worked out from its approval time and payout tries. After a second approval, an earlier period can show it as pending review.

## 17 Dec 2026: business analytics, Component 6 (marketing and loyalty)

Claude's suggestions, not yet decided:

- The owner's page and the Marketing workspace's Reports page use one calculation.
- Membership tiers are now as they stood at the end of the chosen dates, on both pages, instead of today's. The current tier spend limits are used.
- The owner sees totals only; order numbers stay in the Marketing workspace.

## 17 Dec 2026: business analytics, Component 7 (customer support)

Claude's suggestions, not yet decided:

- Human-assisted means a person was asked for, or an executive acted before the final resolution. Everything else is AI only.
- "Resolved" counts tickets whose final resolution falls in the dates and that were still resolved at the close.
- The rating used is the one given for the final round.

## Claude's suggestions, not yet decided: Customers and funnel (PRD-08 J03), 17 Dec 2026

- A visit is counted in the dates it began, even if it runs past midnight.
- A first-time buyer had no confirmed purchase before the chosen dates. Exchanges are not purchases.
- The bag step is the bag page being opened.
- The visitor cookie lasts a year. The same page reloaded within a minute is one row.
- Staff browsing the store count as visitors, and nothing filters out bots that run scripts.
- A new privacy notice page (/privacy, linked in the footer) describes the cookie and the visit record. Its wording needs my approval.

## 17 Dec 2026: virtual try-on (PRD-01 J12)

Claude's suggestions, not yet decided:

- Uploads follow the approved media policy (JPEG, PNG or WebP, shrunk in the browser to under 3 MB), not the wireframe's 10 MB placeholder. A source file of up to 10 MB can still be chosen.
- The image model is `gemini-nano-banana-3`, as in the proof of concept. `GEMINI_IMAGE_MODEL` can change it.
- A repeated request is refused, because no preview is kept to send again. A failed preview does not count towards the five.
- A preview already being made when the shopper cancels may still count, and the page says so.
- If the try-on picture shows another colour, the chosen variant's own picture is sent instead.
- Up to five eligible sarees can be chosen on the page, the same weave first. The photo is kept while switching.

## 17 Dec 2026: wishlist (PRD-01 J11, story 83 and 84)

Claude's suggestions, not yet decided:

- Built from the wishlist wireframe and its build guide. Sharing and restock alerts stay deferred.
- A heart saves the product. A piece moved from the bag also keeps its size, blouse choices, custom colour and quantity, so one product can have several entries. This needed a migration on `wishlist_item`.
- Taking the heart off a product removes all its entries, with Undo.
- There is no "out of stock" state, because ready items never run out. A withdrawn piece shows no details and can only be removed.
- Stitching and custom colour are chosen on the product page; adding to the bag from there removes the saved entry.
- The stylist does not exist yet, so it has no hearts.

## 17 Dec 2026: AI personal stylist (PRD-01 J10 and J11)

Claude's suggestions, not yet decided:

- Following PRD-09 over Architecture.md: stylist conversations are never saved. They stay in the browser tab until sign-out, reload or "New conversation".
- Removing a preference chip re-ranks without the AI and takes no daily message. Off-topic and failed requests take none either.
- The budget and the kind of piece are binding. Other wishes only change the order, and a piece that misses one is labelled an alternative with a fixed message.
- A complete look is two pieces: a saree with a blouse, or a kurta with a dupatta, stole or shawl.
- Stitching, sizes and custom colour are chosen on the product page. The stylist adds only pieces that need no choice.
- Photos go to the text model with the request and need consent each time. There is no age limit on the stylist.

## 17 Dec 2026: Recently Viewed (PRD-01 J05, story 33)

Claude's suggestions, not yet decided:

- Built from the Recently Viewed wireframe and its build guide. The history is product IDs only, held in the browser tab; nothing is saved to the database.
- The list is wiped on sign-in, sign-out, expiry, account switch and password change.
- "Recently viewed" sits under "More" and in the phone menu. A sixth header icon overflowed the page at 1440px.
- Cards behave as in the shop: the card opens the product page and "Quick view" opens the dialog.
- One visit holds at most 100 products.
- There is no "temporarily unavailable" label, because this release has no such state. Hidden or withdrawn products are left out.

## 17 Dec 2026: FAQ and Terms and Conditions

My decisions:

- Build the FAQ and the Terms and Conditions as static pages from their wireframes and instructions.
- Remove "Review draft" from the Terms and Conditions.
- Business and grievance contacts are the Customer Support details.
- The Terms take effect on 1 January 2026.

Claude's suggestions, not yet decided:

- The pages are at /help/faq and /terms. The server builds them on each request, because their words are in the database. Help and the FAQ share five answers.
- Image search, AI colour previews and saved measurements are left out, because they are not built.
- The Terms also state the stitching charge (₹799 or 10% of the saree price, whichever is higher).
- No support phone number or email exists, so none is shown. A guest therefore cannot raise a grievance; a real store needs a public contact.
- The woven pattern is left out, because there is no approved artwork.
- Orders do not yet record which version of the Terms applied. This needs a database change.

## 17 Dec 2026: advanced search and search by image (PRD-01 J04 and J05)

My decisions:

- Build advanced search from the wireframe and its build guide.

Claude's suggestions, not yet decided:

- Search stays on the shop page (`/products`). The header's search icon opens it with the search box focused.
- Typed words match the start of a word, so "red" no longer finds "embroidered". "Under" excludes the amount; "up to" includes it.
- The catalogue records no weight or season, so "lightweight", "summer" and "monsoon" narrow nothing and the shopper is told. The wireframe's "summer means cotton" rule was not copied.
- Image search compares the picture with each product's catalogue details (name, weave, fabric, colours, description), not with its photographs. Sending every photograph on each search would be slow and costly. No model wording is shown, only "Similar: colour, motif, texture, shape".
- A search that finds no confident match still takes one message, because the AI did the work. A failed one is given back.
- Consent is asked on the search itself and is not saved to the account.
- The reference picture is dropped when the shopper leaves the shop page, so opening a product and going back starts from the word search.
- Popularity is units sold less cancellations, including the sample orders.
- Every listing card now shows fabric and, where there are reviews, the rating.

## 17 Dec 2026: My Account, the rest of the wireframe

### Claude's choices filling gaps, for my review

- My Account is now a shell (`/account` layout) with the wireframe's 11-item side menu: Overview, My orders, Returns & refunds, Wishlist, Membership, Profile, Addresses, Measurements, Preferences, Password & security, Help & tickets. New pages: `/account` (overview), `/account/profile`, `/account/addresses`, `/account/measurements`, `/account/preferences`, `/account/security`. Orders, returns, wishlist, membership and help stay on their existing pages; the menu links to them, so the menu is not shown on those pages.
- Password change and account closing moved from `/account` to `/account/security`; the confirmation redirect is `/account/security?notice=password`.
- Addresses: new column `address.is_default` (migration `20261226000000_address_default`, applied to the development database). One default per shopper, enforced by a partial unique index. The first saved address is the default; removing the default promotes the newest. Checkout lists the default first and the first address saved at checkout becomes the default. Editing checks the version shown on the form, so an edit made in another tab is not overwritten. Limit 10.
- Measurements: a profile is complete (all ten fields, quarter-inches, ranges and "underbust not above bust" from the checkout rules; the wireframe preview also required complete profiles). Unique name per shopper ignoring case. Editing raises the version; bag lines keep their own copy of the numbers. A profile used by a line in the bag cannot be deleted (as in the wireframe). Limit 10.
- Preferences: marketing, AI and try-on are three separate choices. A timestamp changes only for the choice that flipped; withdrawing clears it. Marketing and try-on were already enforced downstream (campaign audience, try-on consent). The AI choice is stored but does not yet block the stylist, because my earlier decision is that photos need consent each time and the stylist has no age limit. Tell me if you want the stylist to require this switch.
- Not built here (exist elsewhere or out of this slice): inline order tracking and cancel/return forms inside the account shell, in-account points history (it is on `/membership`), ticket list inside the account (help page).
- Strings are `acct.*` rows in `data/content/strings.json` (117 added, seeded with `npm run seed:content`).

### 17 Dec 2026: stylist follows the AI preference (my decision)

- The stylist now needs the saved AI choice (`customer.ai_consent_at`), the same way try-on needs its own. Asking the AI is refused with a clear message without it; the server checks before calling Gemini and again after, so an answer is dropped (and the message given back) if consent is withdrawn meanwhile. The chip filters never call the AI and stay open. A photo still needs its own tick each time.
- The stylist page has a checkbox that saves immediately and is the same switch as My Account, Preferences. Image search and support chat are not changed.

### 17 Dec 2026: image search and support chat follow the AI preference (my decision)

- All three AI features now need the saved AI choice (`customer.ai_consent_at`, set in My Account, Preferences or on the feature's own box): stylist, image search and support chat. This replaces the earlier note that image search consent "is not saved to the account"; the per-picture tick on image search and per-photo tick on the stylist stay as well. The check is one shared function (`src/modules/ai/consent.ts`) and one shared save action (`src/modules/ai/actions.ts`).
- Server order: signed in, then consent, then the allowance is reserved, then Gemini is called, then consent is checked again. Withdrawing while the AI answers throws the answer away and gives the message back.
- Support chat: only the AI answers need it. The fixed replies (another order's number, "I want a person") and the ticket buttons, FAQs and tickets work without it, so a shopper can always reach a human.


## 17 Dec 2026: "Our story" dropped

### My decisions

| Topic | Decision |
|---|---|
| Our story page | Not built, and the menu link is removed. The wireframe page is only about weavers and points to Stories and Heritage, which already sit in the Our Weavers menu. |

### Claude's note

- The page came from the Stories wireframe (`/our-story`, "About HandloomHaat") and two build guides that asked to keep the route. The homepage wireframe has no such link.
- Removed from `data/content/nav.json`, from the hidden-links list in `src/config/navigation.ts` (now empty), and the menu row was deleted from the development database. A production database needs the same row deleted.

## 17 Dec 2026: review of open points (decisions.xlsx)

### My decisions

| Topic | Decision |
|---|---|
| Rule for all rows I did not mark | Treat as approved if it is already built, and as Later if it is not built yet. Fundamental points for the demo were asked about separately (below). |
| B01 AI colour preview | Approved, option A: build the Gemini preview (sign-in needed, shared daily limit, `store: false`, "may not be accurate" notice, never saved, "AI is not available right now" on failure). |
| B02 AI weave story | Approved, option A: generate once per weave with Gemini, save it, show with an AI label to everyone. |
| B03 "Use my location" | Approved, option A: fills city and pincode at checkout (OpenStreetMap lookup, D038). |
| Build order | All three, one at a time (B01, then B02, then B03), after today's quality checks. |
| B04 error states, B05 Terms version on orders, B06 public grievance contact, B07 PRD-09 gaps | Later (B04: option C, B05: option B, B06: option C). |
| B08 typeface | Approved, option B: Source Serif 4 at weight 400 or 500 for large headings only. The brand guide needs a one-line note. |
| B09 lint errors in the import scripts | Rejected. They are fixed in another session. |
| B10 production database, B11 Vercel deploy and Lighthouse | Later: done tomorrow with the production deployment. Today is for quality checks. |
| B12 submission pack | Later, and the last thing done today. Remind me at the end. |
| B13 browser review | Approved. I review every page, one at a time. |
| D001, D002 try-on | Not applicable: Google is used and the proof of concept is done. |
| D003, D004, D014 | Later. |
| D005 to D013, D015 to D026 | Approved (D006 and D015 as they are). |
| Demo timing (D194) | The packing wait stays at 10 minutes minimum. For the demo, use pre-seeded orders at different stages and place one live order to show the wait starting. |

### Claude's note

- Rows D027 onward follow the rule above. Rows that said "not built" and are now built (for example the cart extras, My Account pages, the woven pattern, the sign-in picture, quick view) are approved. Those still not built stay Later.
- The one-minute timer in production (D049) is already planned: Supabase Cron calls the protected route every minute (README, production section). It is set up with B10 tomorrow.
- D033 (shorten the wait for a demo) was replaced by D194 earlier and stays replaced.

## 17 Dec 2026: Category order in listings

When a product listing (PLP) shows more than one category, the default "Featured" order groups them like this:

1. Silk Sarees
2. Silk Cotton Sarees
3. Cotton Sarees
4. Women Kurtas
5. Women Blouses
6. Men Kurtas
7. Men Shirts
8. Dupattas
9. Shawls
10. Stoles

- Inside each group, the newest product comes first. A search keeps its best word match first, then this order.
- A collection still follows the Catalog Manager's own order.
- Explicit sorts (price, newest, popular, name) are not grouped, so they stay a true price, date or name order.
- A category not in the list goes after Stoles, until you place it.
- Where it lives: `CATEGORY_ORDER` in `src/modules/storefront/listing-query.ts`. Change the order there.



## 17 Dec 2026: AI colour preview built (B01)

### My decisions

| Topic | Decision |
|---|---|
| AI colour preview | Built as approved (option A). |

### Claude's note

- In the Customisation Studio, once a custom colour is chosen, a "Show an AI preview" button appears. The instant in-browser tint stays as the free approximation; the AI picture is optional and replaces it only while that colour and size stay chosen.
- Needs sign-in (the studio already does) and the saved AI choice (a tick box on the spot, the same switch as My Account, Preferences). One AI message of the shared 20 a day is used per picture; the button says so. A used request key cannot be replayed to get free pictures.
- Server side (`src/modules/studio/colour-preview.ts`, route `/api/colour-preview`): the server picks the product's own catalogue photo (the browser sends no picture, only the product, size and colour), asks Gemini with `store: false`, and returns the picture to the browser. Nothing is saved in the database, storage or a log. Consent is checked again after the AI answers. On any failure the message is given back and the shopper sees "AI is not available right now. You can still order this colour."
- If the piece already comes in the chosen colour, no AI is used and the shopper is told to pick that colour on the product page (its own photographs are the preview).
- The page labels the picture "AI-generated ... may not be accurate". Production needs `npm run seed:content` for the new `studio.ai.*` strings.


## 17 Dec 2026: AI weave story built (B02)

### My decisions

| Topic | Decision |
|---|---|
| AI weave story | Built as approved (option A): generated once per weave and state with Gemini, saved, shown to everyone with an AI label. |

### Claude's note

- Shown on the product page, above the craft passport, as "About the {weave} weave", with "AI-generated story. It may be imperfect, so check the craft passport below for this piece's details." Guests see it. If there is no story the section is simply absent.
- The story is written ahead of time by `npm run weave-stories`, not when a shopper opens a page, so visitors cannot cause AI calls or cost. It adds only missing stories and never changes a saved one. The same weave in another state has its own story (`weave_story.source_key`, no migration needed).
- The AI sees only the weave, the state and the catalogue's own technique, materials and process notes for that weave (`store: false`). The server accepts a story only if it is 35 to 70 words, plain text, with no numbers, links or markup, and no words like certified, GI tag, award, guarantee or authentic. It asks twice, then gives up and the page stays as it was.
- Development has 31 stories (30 on the first run, 1 on the second). Production needs `npm run seed:content` (two new strings, `pdp.story.*`) and then `npm run weave-stories` with `GEMINI_API_KEY` set. A product given a new weave or state shows no story until the script is run again.


## 17 Dec 2026: "Use my location" built (B03)

### My decisions

| Topic | Decision |
|---|---|
| "Use my location" | Built as approved (option A), using the free OpenStreetMap lookup (D038). |

### Claude's note

- A "Use my location" button sits at the top of the delivery address form, both at checkout and in My Account, Addresses (not the billing address). The browser asks permission; our server sends the place once to OpenStreetMap and returns the city, state and PIN code, which fill the form for the shopper to check and edit. Anything the lookup could not find is left as typed.
- If permission is refused, the browser cannot share a location, the place is outside India, or the lookup fails, the shopper sees a short message and types the address as before.
- Server side (`src/modules/location/`, route `/api/location`): signed-in shoppers only. Coordinates are rounded to about 10 metres, checked to be inside India, and sent with a generic client name. Nothing is saved or logged, the reply is not cached, and a shopper must wait 3 seconds between tries (OpenStreetMap's free service asks for light use). There is no database change and no new dependency.
- Production needs `npm run seed:content` for the new `checkout.locate.*` strings. The free OpenStreetMap service has no guarantee of uptime or volume, which is acceptable for a demo; a paid geocoder would be the change for real traffic.


## 18 Dec 2026: README review, stale tests, weaver login and what is left

### My decisions

| Topic | Decision |
|---|---|
| README | I wrote an updated README and asked Claude to review and update it as required. |
| Stale account tests | Fix the three stale account browser tests. |
| Weaver login (D101) | No weaver login has been created yet. |
| B12 submission pack | The last item of the day, with a reminder. Still open. |

### Claude's note

- **README:** Reviewed and updated in place. Fixed the closing line that said AI weave stories were not built and the allowance sentence (stylist, support chat, image search and AI colour previews share the 20 a day; try-on has its own 5). Added the colour preview, weave story and "Use my location", `npm run weave-stories`, the production seeding steps, a walkthrough that follows the brief's "done when" checks, and the list of places where decisions override the brief.
- **Stale tests:** Three tests in `tests/e2e/account.spec.ts` were out of date with reworded labels ("Returns & exchanges", "Allow AI features", address cards now show their label). Fixed in the tests only; the app was not wrong. All 7 tests in that file pass.
- **D101 is out of date:** The line "Assigning the Artisan / Weaver role does not yet link the login to a weaver profile" (earlier note) no longer applies. The Access Administrator links a staff login to one weaver profile in the staff directory (`setStaffWeaverAction`, audited), and the role then shows only that maker's own profile, jobs and earnings. An unlinked weaver login sees a message, not other makers' work. The e2e test `staff-artisan-jobs.spec.ts` covers it.
- **Still to do for the weaver demo (data, not code):** create a fictional weaver login, give it the Artisan / Weaver role and link it to a weaver profile; place a customised order from that weaver; sign in as the weaver and mark the job ready. A customised order packs 10 minutes after its last custom item is ready, so mark one ready before the demo so it is already moving.
- **Session log:** Written to `logs/2026-12-17-wireframe-gaps-decisions-and-ai-extras.md`, with a redacted transcript kept locally in `logs/raw/` (not committed). This is a written summary, not an official `/export`.
- **Secrets check:** Tracked and unignored files were scanned for keys, database passwords and email addresses. None found; `.env` is git-ignored.

### Still open

| Item | State |
|---|---|
| B08 typeface (weight 400 or 500 for large headings) | Approved, not yet applied, and the brand guide needs a one-line note. |
| B10 production database and the one-minute Supabase Cron timer | Later: done with the production deployment. The demo depends on the timer. |
| B11 Vercel deploy and desktop Lighthouse | Later: done with the production deployment. |
| B12 demo script, image-credits section, `/export` and commits | Open. Image sources are needed from the owner. The timer SQL could be added back to the README with placeholders only. |
| B04 to B07 | Later. If time allows, do the "someone else's order returns 404" test first, as it is a CLAUDE.md security rule. |
| Demo data | The 60 days of sample orders and the pre-seeded demo orders at different stages must be on the production database. Not yet confirmed. |
| AI colour preview in the cart's Edit dialog | Not built. The studio has it. |


## 18 Dec 2026: Artisan Production reports built

### My decisions

- Build production stages and delivery performance for the Business Owner, replacing the "Coming soon" placeholders.
- Update `CLAUDE.md` and PRD-08 (J05) to match. This supersedes the earlier row in this file that said stages and delivery performance are placeholders.

### Claude's note

- Both reports are read-only and use existing order and job data, so there is no migration. Delivery is credited to the assigned artisan against the order's promised date. A job promised on the last day of the period is not counted late yet.
- Campaign views and clicks were then built at the owner's request. They use a new `campaign_event` table (migration `20261228000100_campaign_events`, applied to the development database only; production needs `npm run db:migrate`) and the existing anonymous visitor cookie.
- A view is counted when a campaign banner slide shows or a featured collection is half on screen; a click when its link is followed. One row for each visitor, campaign and kind per minute. Only running campaigns are counted. Not counted: campaign articles and lookbooks, and anything off the homepage.
- Click-through is clicks as a share of views, shown in both marketing reports. This supersedes the "not tracked" line in PRD-05, which was updated.

## 18 Dec 2026: Mail Outbox screen

### My decisions

- Build the Mail Outbox screen at `/internal/mail`, in both repositories.

### Claude's note

- The Mail Outbox is a staff account of kind `OUTBOX` holding only `mail.read`. It uses the existing staff sign-in at `/internal`, not a separate sign-in page as `engineering/Architecture.md` describes. Every other staff action still requires a `HUMAN` account, so it can open nothing else. A human given `mail.read` is refused.
- Create it by setting `SEED_OUTBOX_EMAIL` in `.env` and running `npm run setup:staff`. A blank `SEED_OUTBOX_PASSWORD` is filled with a strong one and never printed. There is no migration.
- The screen lists messages newest first, 20 a page, with search by recipient, subject or type. This supersedes the "Mail Outbox detail: out of scope" row above only for reading messages; it stays a simulation.
- The Mail Outbox sign-in belongs to the database administrator (Vikram Joshi, `DB_ADMIN_CONTACT_EMAIL`). `SEED_OUTBOX_EMAIL` is set to that address in the local `.env`, and the account was created in the development database on 18 Dec 2026. It is a separate account from the Access Administrator and cannot open anything but `/internal/mail`.
- Registration now saves one `welcome` message to the Mail Outbox (subject "Welcome to HandloomHaat", no link, unique per shopper). A failure to save it is logged and never undoes the registration. This replaces the earlier demo-script note that registration sends no email. The membership welcome is still sent only when the shopper joins.

# HandloomHaat | Artisan & Weaver Management

**PRD-04 · v0.2 · Draft for review · 14 December 2026**

## 1. Purpose and scope

An artisan can contribute to HandloomHaat without ever signing in. An Artisan & Weaver Manager can maintain the same records and report progress on the artisan’s behalf. Customers can see who made a product, explore the craft and follow work on their order.

This release covers profiles, craft evidence, product links, assigned work and simulated earnings. Actual settlements and payouts are out of scope. Every maker is assumed to have unlimited capacity.

## 2. Roles and boundaries

| Role | Permitted actions |
|---|---|
| Artisan & Weaver Manager | Onboard artisans, maintain all profiles and evidence, link products, and update any assigned work on behalf of the maker. |
| Artisan / Weaver | Edit own profile, portfolio, evidence, manage assigned jobs and view own simulated earnings. Login is optional. |
| Catalog Manager | Check maker and passport details before publishing under PRD-03. |
| Customer, including guests | Read public profiles and product passports. Only signed-in customers can track their own orders. |

Profile and evidence changes require no approval. PRD-02 governs account access. Product publication remains a separate catalog action.

## 3. User journeys and acceptance checks

### J01 · Onboard an artisan without requiring an account

- [ ] Create a profile with the maker’s name, location, craft specialities and story without requiring an email address, password or invitation. Find it by name, state or craft.
- [ ] Link an optional account to that profile under PRD-02. Existing products, evidence and work history remain attached to the same record.
- [ ] Disable the login. The manager can still maintain the profile and report progress without interrupting active work.

### J02 · Maintain a shared profile and portfolio

- [ ] As the artisan, edit the story and add photographs of past work. As the manager, update the same profile. Both changes appear without a separate approval step.
- [ ] Record the actual editor, time and changes for each update, including work entered on behalf of an artisan. Reject attempts by another artisan to edit the record.
- [ ] Open the public profile from a featured story and a product. Verify the maker’s name, region, techniques, portfolio and published products. Exclude private contact details, earnings and job records.

### J03 · Credit the maker and document authenticity

- [ ] As manager, link a product to its maker. Verify the listing, product details, maker page and digital craft passport agree on the attribution.
- [ ] As artisan or manager, add or replace relevant certificates, origin details and process photographs. Evidence is shown without any verification or source label.
- [ ] Open the passport as a guest. Check the maker, origin, technique, materials, production process, public evidence and care instructions against the linked records. Missing mandatory information blocks new publication under PRD-03.
- [ ] Correct a maker link and verify current product pages reflect the change. Unpublishing the product must leave its purchased passport accessible through order history.

### J04 · Receive customised work

- [ ] Confirm an order containing a ready item and a customised item. Create a job only for the customised item, and do not duplicate jobs on a confirmation retry.
- [ ] Assign each job, including blouse stitching, to the product's linked weaver. Show item, quantity, required shade, stitching choices, relevant measurements, instructions and due date. Keep distinct configurations separate.
- [ ] Let the artisan or manager respond to special instructions. Routine work proceeds without mandatory acknowledgement or producer approval for a custom colour.

### J05 · Mark work ready and ship

- [ ] The weaver or the manager marks a job ready. The customer sees the order as ready, whoever pressed it.
- [ ] An order ships as one parcel. When all its customised items are ready, the AI Customer Support Agent starts packing and shipping once, with no manual step.
- [ ] After that start, the order moves to packed, shipped and delivered automatically, one step a minute in this simulation.
- [ ] An order with no customised items starts that flow automatically 10 minutes after confirmation. The wait is a setting.
- [ ] Customised items cannot be cancelled (PRD-06).

### J06 · Review simulated earnings

- [ ] Show the artisan their own completed jobs, illustrative amounts, payment status and payment history. Check totals against the underlying demo entries.
- [ ] Verify one artisan cannot view another’s earnings. Marking a demo entry paid does not initiate a transfer or change the customer’s payment status.

## 4. Decisions for review

- **Earnings.** Proposed rule: use sample amounts and payment dates for this build. No payout calculation or settlement workflow is required.

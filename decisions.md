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

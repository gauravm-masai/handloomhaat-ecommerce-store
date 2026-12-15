// One rule for which products a visitor may see, shared by every storefront
// list, link and search (LLD section 4, Discovery). Member-only products are
// left out for everyone who has not joined.
export const publicProducts = { status: "PUBLISHED", memberOnly: false } as const;

/**
 * The same rule for someone who may be a member: members of any tier also see
 * member-only pieces (PRD-05 J05). Guests and shoppers who have not joined get
 * exactly the public rule, on every route including a direct link.
 */
export const productsFor = (isMember: boolean) => (isMember ? ({ status: "PUBLISHED" } as const) : publicProducts);

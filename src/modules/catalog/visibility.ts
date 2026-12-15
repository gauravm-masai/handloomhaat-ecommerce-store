// One rule for which products a visitor may see, shared by every storefront
// list, link and search (LLD section 4, Discovery). Member-only products are
// left out until sign-in and loyalty are built.
export const publicProducts = { status: "PUBLISHED", memberOnly: false } as const;

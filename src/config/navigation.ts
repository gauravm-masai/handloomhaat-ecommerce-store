/*
 * Pages the menus and wording already point to but that are not built yet. Their
 * links are left out until then: remove a path here in the change that builds it.
 */
const NOT_BUILT = ["/stylist", "/wishlist", "/our-story"];

export const isBuilt = (href: string) => !NOT_BUILT.includes(href.split(/[?#]/)[0]);

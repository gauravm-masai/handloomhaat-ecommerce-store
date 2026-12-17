/**
 * Words for the full-page error screens. They are written here, not read from the
 * database, because these screens must still work when the database or content
 * service is down (Error & Exception States guide: "keep essential fallback strings").
 */
export const ERROR_COPY = {
  notFound: {
    kicker: "404 / Page not found",
    heading: "We couldn’t find that page.",
    body: "The link may be outdated or the page may have moved. Explore our handwoven pieces or visit Help.",
  },
  failure: {
    kicker: "500 / Server error",
    heading: "Something went wrong.",
    body: "We couldn’t load this page. Please try again in a moment. Nothing you were doing has been repeated.",
    reference: "Reference",
  },
  maintenance: {
    kicker: "Scheduled maintenance",
    heading: "We’ll be back soon.",
    body: "The store is temporarily offline for maintenance. If you were paying, check your order status when we reopen before trying again.",
    check: "Check availability",
  },
  discontinued: {
    kicker: "Collection / No longer available",
    heading: "This piece is no longer available.",
    body: "We’ve retired this design from the collection. Browse other pieces available today.",
  },
  expired: {
    heading: "Your session has ended",
    body: "For your security you were signed out. Sign in again to carry on, or keep browsing as a guest.",
    guest: "Continue as guest",
  },
  shop: "Shop the collection",
  help: "Visit Help",
  retry: "Try again",
} as const;

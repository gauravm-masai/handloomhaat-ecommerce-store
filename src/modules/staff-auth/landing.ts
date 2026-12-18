// The internal area's addresses and each person's home page. Pure, so it is tested directly.
// Pages and actions still check permissions themselves.

export const SIGN_IN_PATH = "/internal";
export const NO_ACCESS_PATH = "/internal/no-access";
export const PASSWORD_PATH = "/internal/set-password";

export type Workspace = {
  title: string;
  /** One grant, or any of several. */
  permission: string | string[];
  home: string;
  /** A tab with its own permission is shown only to those who hold it. */
  tabs: { href: string; label: string; icon: "staff" | "agent" | "shield" | "box" | "grid" | "layers" | "tag" | "sparkle"; permission?: string; /** Shown instead of the label to those who may not see prices. */ unpricedLabel?: string }[];
};

/** The workspaces that exist, in navigation order. Add each new one here when it is built. */
const MARKETING_GRANTS = ["marketing.campaign.manage", "marketing.content.manage", "marketing.loyalty.manage", "marketing.analytics.view"];

const FINANCE_GRANTS = ["refund.process", "payment.dispute.advise", "payment.record.view", "invoice.view", "settings.financial.change"];

export const WORKSPACES: Workspace[] = [
  {
    title: "Access management",
    permission: "access.staff.manage",
    home: "/internal/access/staff",
    tabs: [
      { href: "/internal/access/staff", label: "Staff accounts", icon: "staff" },
      { href: "/internal/access/agents", label: "AI agents", icon: "agent" },
      { href: "/internal/access/roles", label: "Roles & permissions", icon: "shield" },
    ],
  },
  {
    title: "Customer support",
    permission: ["support.escalation.handle", "order.all.view", "settings.operational.change"],
    home: "/internal/support/tickets",
    tabs: [
      { href: "/internal/support/tickets", label: "Support queue", icon: "agent", permission: "support.escalation.handle" },
      { href: "/internal/support/orders", label: "Orders", icon: "box", permission: "order.all.view" },
      { href: "/internal/support/returns", label: "Returns", icon: "layers", permission: "order.all.view" },
      { href: "/internal/support/refunds", label: "Refunds", icon: "tag", permission: "order.all.view" },
      { href: "/internal/support/settings", label: "Settings", icon: "shield", permission: "settings.operational.change" },
    ],
  },
  {
    title: "Finance",
    permission: FINANCE_GRANTS,
    home: "/internal/finance/refunds",
    tabs: [
      { href: "/internal/finance/refunds", label: "Refund requests", icon: "box", permission: "refund.process" },
      { href: "/internal/finance/questions", label: "Payment enquiries", icon: "agent", permission: "payment.dispute.advise" },
      { href: "/internal/finance/payments", label: "Payment attempts", icon: "tag", permission: "payment.record.view" },
      { href: "/internal/finance/invoices", label: "Invoices", icon: "layers", permission: "invoice.view" },
      { href: "/internal/finance/settings", label: "Financial settings", icon: "shield", permission: "settings.financial.change" },
    ],
  },
  {
    title: "Business analytics",
    permission: ["report.dashboard.view", "report.report.view"],
    home: "/internal/analytics",
    tabs: [
      { href: "/internal/analytics", label: "Overview", icon: "grid", permission: "report.dashboard.view" },
      { href: "/internal/analytics/sales", label: "Sales & orders", icon: "tag", permission: "report.report.view" },
      { href: "/internal/analytics/customers", label: "Customers & funnel", icon: "staff", permission: "report.report.view" },
      { href: "/internal/analytics/products", label: "Products & crafts", icon: "box", permission: "report.report.view" },
      { href: "/internal/analytics/artisans", label: "Artisan production", icon: "staff", permission: "report.report.view" },
      { href: "/internal/analytics/marketing", label: "Marketing & loyalty", icon: "sparkle", permission: "report.report.view" },
      { href: "/internal/analytics/support", label: "Customer support", icon: "agent", permission: "report.report.view" },
      { href: "/internal/analytics/finance", label: "Payments & refunds", icon: "shield", permission: "report.report.view" },
    ],
  },
  // Before the catalogue, so a Marketing Manager lands on their campaigns.
  {
    title: "Marketing & loyalty",
    permission: MARKETING_GRANTS,
    home: "/internal/marketing/campaigns",
    tabs: [
      { href: "/internal/marketing/campaigns", label: "Campaigns", icon: "sparkle", permission: "marketing.campaign.manage" },
      { href: "/internal/marketing/content", label: "Storefront content", icon: "layers", permission: "marketing.content.manage" },
      { href: "/internal/marketing/offers", label: "Offers & coupons", icon: "tag", permission: "marketing.campaign.manage" },
      { href: "/internal/marketing/members", label: "Members & points", icon: "staff", permission: "marketing.loyalty.manage" },
      { href: "/internal/marketing/rules", label: "Loyalty rules", icon: "shield", permission: "marketing.loyalty.manage" },
      { href: "/internal/marketing/reports", label: "Reports", icon: "grid", permission: "marketing.analytics.view" },
    ],
  },
  // Before the catalogue, so an Artisan & Weaver Manager lands on their makers.
  {
    title: "Maker management",
    permission: ["artisan.profile.manage", "production.update"],
    home: "/internal/artisans",
    tabs: [
      { href: "/internal/artisans", label: "Artisans & weavers", icon: "staff", permission: "artisan.profile.manage" },
      { href: "/internal/artisans/products", label: "Product links", icon: "layers", permission: "artisan.product.link" },
      { href: "/internal/artisans/jobs", label: "Production jobs", icon: "box", permission: "production.update" },
    ],
  },
  {
    title: "My workspace",
    permission: ["artisan.own.edit", "production.assigned.update", "artisan.earnings.own.view"],
    home: "/internal/maker/profile",
    tabs: [
      { href: "/internal/maker/profile", label: "My profile", icon: "staff", permission: "artisan.own.edit" },
      { href: "/internal/maker/work", label: "My work", icon: "box", permission: "production.assigned.update" },
      { href: "/internal/maker/earnings", label: "My earnings", icon: "tag", permission: "artisan.earnings.own.view" },
    ],
  },
  // Held only by the Mail Outbox account, which can open nothing else.
  {
    title: "Mail Outbox",
    permission: "mail.read",
    home: "/internal/mail",
    tabs: [{ href: "/internal/mail", label: "Messages", icon: "box" }],
  },
  {
    title: "Catalog management",
    permission: "catalog.view",
    home: "/internal/catalog/products",
    tabs: [
      { href: "/internal/catalog/products", label: "Products", icon: "box" },
      { href: "/internal/catalog/categories", label: "Categories", icon: "grid", permission: "catalog.collection.view" },
      { href: "/internal/catalog/collections", label: "Collections", icon: "layers", permission: "catalog.collection.view" },
      { href: "/internal/catalog/variants", label: "Variants & prices", unpricedLabel: "Variants", icon: "tag" },
    ],
  },
];

/** The grants that let someone see prices; the server uses the same two. */
const PRICE_GRANTS = ["catalog.price.view", "catalog.price.change"];

export const opens = (permissions: ReadonlySet<string>, needed: string | string[]) => [needed].flat().some((p) => permissions.has(p));

/** Every workspace these permissions open, shown together with no role switching. */
export const workspacesFor = (permissions: ReadonlySet<string>) =>
  WORKSPACES.filter((w) => opens(permissions, w.permission)).map((w) => ({
    ...w,
    tabs: w.tabs
      .filter((t) => !t.permission || permissions.has(t.permission))
      .map((t) => (t.unpricedLabel && !PRICE_GRANTS.some((p) => permissions.has(p)) ? { ...t, label: t.unpricedLabel } : t)),
  }));

/** Where sign-in takes someone, whatever address they started from. */
export function landingPath(permissions: ReadonlySet<string>): string {
  return workspacesFor(permissions)[0]?.tabs[0]?.href ?? NO_ACCESS_PATH;
}

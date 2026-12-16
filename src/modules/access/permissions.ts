// The permission catalogue and the twelve default roles of PRD-02 section 2.
// Pure data, so the server, the setup script, the role preview and tests share one source.
// A permission's record scope belongs to its code: "own record" and "all records" are
// different codes, so holding one can never widen the other.

export type PermissionDef = { code: string; label: string; scope: string };

export const ROLE_CODES = {
  customer: "customer",
  accessAdmin: "access_admin",
  catalog: "catalog_manager",
  artisanManager: "artisan_manager",
  aiSupport: "ai_support",
  humanSupport: "human_support",
  marketing: "marketing_manager",
  aiFinance: "ai_finance",
  finance: "finance_manager",
  artisan: "artisan",
  owner: "business_owner",
  outbox: "mail_outbox",
} as const;

export type DefaultRole = {
  code: string;
  name: string;
  scope: string;
  /** Whether the Access Administrator may give it to a human staff account. */
  assignable: boolean;
  /** Shown when the role is inspected, for roles that are protected. */
  note?: string;
  permissions: PermissionDef[];
};

const role = (code: string, name: string, scope: string, assignable: boolean, permissions: [string, string][], note?: string): DefaultRole => ({
  code,
  name,
  scope,
  assignable,
  note,
  permissions: permissions.map(([permission, label]) => ({ code: permission, label, scope })),
});

const AUTOMATED = "Automated access only. No staff sign-in, human approvals or permission management.";

export const DEFAULT_ROLES: DefaultRole[] = [
  role(ROLE_CODES.customer, "Customer", "Own shopper records", false, [
    ["profile.own.manage", "Manage own profile"],
    ["cart.own.manage", "Manage own cart and wishlist"],
    ["order.own.view", "View own orders"],
    ["ticket.own.manage", "Manage own tickets"],
  ], "Shopper accounts only. Never combined with staff roles."),
  role(ROLE_CODES.accessAdmin, "Access Administrator", "Internal access records only", false, [
    ["access.staff.manage", "Manage staff accounts"],
    ["access.assignment.manage", "Assign staff roles"],
    ["access.role.manage", "Manage custom roles"],
    ["access.permission.view", "Inspect permissions"],
  ], "Reserved for the single administrator. Business roles cannot be added."),
  role(ROLE_CODES.catalog, "Catalog Manager", "All catalog records", true, [
    ["catalog.view", "View catalog"],
    ["catalog.edit", "Edit catalog"],
    ["catalog.price.view", "View base prices"],
    ["catalog.publish", "Publish catalog"],
    ["catalog.price.change", "Change base prices"],
    ["catalog.collection.view", "View categories and collections"],
    ["catalog.collection.manage", "Manage collections and variants"],
    ["catalog.customisation.manage", "Manage customisation options"],
  ]),
  role(ROLE_CODES.artisanManager, "Artisan & Weaver Manager", "All artisans and production records", true, [
    ["catalog.view", "View catalog"],
    ["artisan.profile.manage", "Manage artisan profiles"],
    ["artisan.product.link", "Link products to artisans"],
    ["production.update", "Update production"],
  ]),
  role(ROLE_CODES.aiSupport, "AI Customer Support Agent", "Routine support cases and ready customised orders", false, [
    ["support.enquiry.answer", "Answer enquiries"],
    ["support.case.routine", "Manage routine cases"],
    ["shipping.custom.start", "Start packing and shipping ready customised orders"],
    ["refund.request", "Request refunds"],
    ["support.case.escalate", "Escalate cases"],
  ], AUTOMATED),
  role(ROLE_CODES.humanSupport, "Human Customer Support Executive", "All orders and cases. Customer details are read-only.", true, [
    ["order.all.view", "View all orders"],
    ["customer.detail.view", "Read customer details"],
    ["support.escalation.handle", "Handle escalations"],
    ["fulfilment.exception.resolve", "Resolve fulfilment exceptions"],
    ["refund.request", "Request refunds"],
    ["settings.operational.change", "Change non-financial settings"],
  ]),
  role(ROLE_CODES.marketing, "Marketing & Loyalty Manager", "Campaigns, offers and loyalty records", true, [
    ["catalog.view", "View catalog"],
    ["catalog.price.view", "View base prices"],
    ["catalog.collection.view", "View categories and collections"],
    ["marketing.campaign.manage", "Manage campaigns and offers"],
    ["marketing.coupon.create", "Create coupons"],
    ["marketing.loyalty.manage", "Manage loyalty and membership"],
    ["marketing.content.manage", "Manage marketing content"],
    ["marketing.analytics.view", "View marketing analytics"],
  ]),
  role(ROLE_CODES.aiFinance, "AI Finance Agent", "Simulated payments and billing", false, [
    ["payment.verify", "Verify payments"],
    ["invoice.issue", "Issue invoices"],
    ["refund.prepare", "Prepare refund requests"],
  ], AUTOMATED),
  role(ROLE_CODES.finance, "Human Finance Manager", "Payments and financial settings", true, [
    ["payment.dispute.advise", "Advise on payment disputes"],
    ["payment.record.view", "View payment attempts"],
    ["invoice.view", "View issued invoices"],
    ["refund.process", "Process refunds"],
    ["settings.financial.change", "Change financial settings"],
  ]),
  role(ROLE_CODES.artisan, "Artisan / Weaver", "Own profile and assigned jobs only", true, [
    ["artisan.own.edit", "Edit own profile"],
    ["production.assigned.update", "Update assigned jobs"],
    ["artisan.earnings.own.view", "View own earnings"],
  ]),
  role(ROLE_CODES.owner, "Business Owner", "Business-wide, read-only", true, [
    ["report.dashboard.view", "View dashboards"],
    ["report.report.view", "View reports"],
    ["report.metric.view", "View business metrics"],
  ]),
  role(ROLE_CODES.outbox, "Mail Outbox", "Simulated messages only", false, [["mail.read", "Read simulated emails"]],
    "This system role cannot be assigned, combined or changed."),
];

/** Kept with their named roles: no custom role may hold them (PRD-02 J10, PRD-07). */
export const RESERVED_PERMISSIONS = new Set(["refund.process", "settings.financial.change", "settings.operational.change", "payment.record.view", "invoice.view"]);

/** What a custom role may be given, grouped by the business role it comes from. */
// A permission shared by several roles is offered once, under the first role that has it.
const offered = new Set(RESERVED_PERMISSIONS);
export const GRANTABLE_GROUPS = DEFAULT_ROLES.filter((r) => r.assignable)
  .map((r) => {
    const permissions = r.permissions.filter((p) => !offered.has(p.code));
    permissions.forEach((p) => offered.add(p.code));
    return { code: r.code, name: r.name, scope: r.scope, permissions };
  })
  .filter((g) => g.permissions.length > 0);

export const GRANTABLE_CODES = new Set(GRANTABLE_GROUPS.flatMap((g) => g.permissions.map((p) => p.code)));

// One description per code. A code shared between roles keeps the scope of the first
// human role that has it.
export const PERMISSIONS: ReadonlyMap<string, PermissionDef> = new Map(
  // A later entry wins, so the human roles go last and in reverse.
  [...DEFAULT_ROLES.filter((r) => !r.assignable), ...DEFAULT_ROLES.filter((r) => r.assignable).reverse()].flatMap((r) => r.permissions.map((p) => [p.code, p] as const)),
);

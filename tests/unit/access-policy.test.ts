// The access rules with no database.
import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES, GRANTABLE_CODES, RESERVED_PERMISSIONS, ROLE_CODES } from "@/modules/access/permissions";
import { effectiveAccess, roleNameKey, roleScope, staffSessionExpired } from "@/modules/access/policy";
import { landingPath, workspacesFor } from "@/modules/staff-auth/landing";

const grant = (code: string) => {
  const role = DEFAULT_ROLES.find((r) => r.code === code)!;
  return { code, name: role.name, permissions: role.permissions.map((p) => p.code) };
};

describe("default roles", () => {
  it("are the twelve of PRD-02, with unique codes", () => {
    expect(DEFAULT_ROLES).toHaveLength(12);
    expect(new Set(DEFAULT_ROLES.map((r) => r.code)).size).toBe(12);
  });

  it("never let staff be given the shopper, administrator, AI or outbox roles", () => {
    const blocked = DEFAULT_ROLES.filter((r) => !r.assignable).map((r) => r.code);
    expect(blocked).toEqual([ROLE_CODES.customer, ROLE_CODES.accessAdmin, ROLE_CODES.aiSupport, ROLE_CODES.aiFinance, ROLE_CODES.outbox]);
  });

  it("give only the Human Finance Manager the refund decision", () => {
    expect(DEFAULT_ROLES.filter((r) => r.permissions.some((p) => p.code === "refund.process")).map((r) => r.code)).toEqual([ROLE_CODES.finance]);
  });

  it("offer no protected or reserved permission to a custom role", () => {
    for (const code of [...RESERVED_PERMISSIONS, "access.staff.manage", "access.role.manage", "mail.read", "cart.own.manage", "payment.verify", "refund.prepare"]) {
      expect(GRANTABLE_CODES.has(code), code).toBe(false);
    }
    expect(GRANTABLE_CODES.has("catalog.publish")).toBe(true);
  });
});

describe("effective access", () => {
  it("is the union of the roles, naming every role that grants each action", () => {
    const editor = { code: "custom_x", name: "Catalog Editor", permissions: ["catalog.view", "catalog.edit"] };
    const access = effectiveAccess([grant(ROLE_CODES.catalog), editor]);
    expect(access.find((p) => p.code === "catalog.edit")!.grantedBy.map((g) => g.role)).toEqual(["Catalog Manager", "Catalog Editor"]);
    expect(access.filter((p) => p.code === "catalog.edit")).toHaveLength(1);
  });

  it("keeps a shared action while another role still grants it, and drops the rest", () => {
    const editor = { code: "custom_x", name: "Catalog Editor", permissions: ["catalog.view"] };
    expect(effectiveAccess([editor]).map((p) => p.code)).toEqual(["catalog.view"]);
    expect(effectiveAccess([])).toEqual([]);
  });

  it("keeps own-record and all-record scopes apart", () => {
    const codes = effectiveAccess([grant(ROLE_CODES.artisan), grant(ROLE_CODES.owner)]).map((p) => p.code);
    expect(codes).toContain("artisan.own.edit");
    expect(codes).not.toContain("artisan.profile.manage");
    expect(roleScope("custom_x", ["artisan.own.edit"])).toBe("Own profile and assigned jobs only");
    expect(roleScope("custom_y", [])).toBe("No records");
  });
});

describe("where staff land", () => {
  it("sends the administrator to staff accounts, and anyone without a workspace to one page", () => {
    expect(landingPath(new Set(["access.staff.manage"]))).toBe("/internal/access/staff");
    expect(landingPath(new Set(["catalog.view"]))).toBe("/internal/catalog/products");
    expect(landingPath(new Set(["access.staff.manage", "catalog.view"]))).toBe("/internal/access/staff");
    expect(landingPath(new Set(["report.metric.view"]))).toBe("/internal/no-access");
    expect(landingPath(new Set())).toBe("/internal/no-access");
  });

  it("sends the Mail Outbox to its messages and shows it only that workspace", () => {
    const outbox = new Set(DEFAULT_ROLES.find((r) => r.code === ROLE_CODES.outbox)!.permissions.map((p) => p.code));
    expect(landingPath(outbox)).toBe("/internal/mail");
    expect(workspacesFor(outbox).map((w) => w.title)).toEqual(["Mail Outbox"]);
    expect(workspacesFor(new Set(["access.staff.manage", "catalog.view"])).map((w) => w.title)).not.toContain("Mail Outbox");
  });
});

describe("workspace tabs", () => {
  it("leave category and collection screens to those who may view them", () => {
    const tabs = (codes: string[]) => workspacesFor(new Set(codes)).flatMap((w) => w.tabs.map((t) => t.label));
    expect(tabs(["catalog.view"])).toEqual(["Products", "Variants"]);
    expect(tabs(["catalog.view", "catalog.price.view"])).toEqual(["Products", "Variants & prices"]);
    expect(tabs(["catalog.view", "catalog.collection.view"])).toEqual(["Products", "Categories", "Collections", "Variants"]);
  });
});

describe("names and sessions", () => {
  it("treats spacing and case as the same role name", () => {
    expect(roleNameKey("  Catalog   EDITOR ")).toBe(roleNameKey("catalog editor"));
  });

  it("ends a staff session after 30 idle minutes or 8 hours", () => {
    const start = new Date("2026-12-16T04:00:00Z");
    const after = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
    expect(staffSessionExpired({ createdAt: start, lastSeenAt: start }, after(29))).toBe(false);
    expect(staffSessionExpired({ createdAt: start, lastSeenAt: start }, after(30))).toBe(true);
    expect(staffSessionExpired({ createdAt: start, lastSeenAt: after(470) }, after(479))).toBe(false);
    expect(staffSessionExpired({ createdAt: start, lastSeenAt: after(479) }, after(480))).toBe(true);
  });
});

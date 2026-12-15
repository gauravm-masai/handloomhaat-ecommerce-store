import { describe, expect, it } from "vitest";
import { checkExpectations } from "@/modules/catalog/import/expect";
import { decodeRow, encodeRow, humaniseRows } from "@/modules/catalog/import/rows";
import { assertDevelopment, maskRef, projectRef } from "@/modules/catalog/reset/guard";
import { planDeletes, type Edge } from "@/modules/catalog/reset/graph";
import { mapLimit } from "@/modules/catalog/import/pool";

const REF = "abcdefghijklmnopqrst";
const DEV = {
  APP_ENV: "development",
  DATABASE_URL: `postgresql://postgres.${REF}:x@pooler.example:6543/postgres`,
  DIRECT_URL: `postgresql://postgres:x@db.${REF}.supabase.co:5432/postgres`,
  SUPABASE_URL: `https://${REF}.supabase.co`,
};

describe("the development-only guard", () => {
  it("passes only with every rule met and the project reference typed", () => {
    expect(assertDevelopment(DEV, REF)).toEqual({ ref: REF, masked: maskRef(REF) });
  });

  it("refuses without APP_ENV=development", () => {
    expect(() => assertDevelopment({ ...DEV, APP_ENV: undefined }, REF)).toThrow(/APP_ENV=development/);
    expect(() => assertDevelopment({ ...DEV, APP_ENV: "production" }, REF)).toThrow(/APP_ENV=development/);
  });

  it("refuses on the hosting platform or in production mode", () => {
    expect(() => assertDevelopment({ ...DEV, VERCEL: "1" }, REF)).toThrow(/production or hosted/);
    expect(() => assertDevelopment({ ...DEV, NODE_ENV: "production" }, REF)).toThrow(/production or hosted/);
  });

  it("refuses when the database and storage are different projects", () => {
    const other = { ...DEV, SUPABASE_URL: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co" };
    expect(() => assertDevelopment(other, REF)).toThrow(/same Supabase project/);
    expect(() => assertDevelopment({ ...DEV, DIRECT_URL: undefined }, REF)).toThrow(/could not read a Supabase project/);
  });

  it("refuses the project named as production", () => {
    expect(() => assertDevelopment({ ...DEV, PRODUCTION_PROJECT_REF: REF }, REF)).toThrow(/PRODUCTION_PROJECT_REF/);
  });

  it("refuses without the typed reference, and does not print it in full", () => {
    expect(() => assertDevelopment(DEV, undefined)).toThrow(/--confirm/);
    expect(() => assertDevelopment(DEV, "wrong")).toThrow(/--confirm/);
    try {
      assertDevelopment(DEV, undefined);
    } catch (error) {
      expect((error as Error).message).not.toContain(REF);
    }
    expect(projectRef("https://nothing")).toBeNull();
  });
});

const edge = (child: string, parent: string, action: string, over: Partial<Edge> = {}): Edge => ({ child, parent, action, column: `${parent}_id`, required: true, ...over });

describe("working out what the reset empties", () => {
  const base: Edge[] = [
    edge("variant", "product", "r"),
    edge("product_image", "product", "c"),
    edge("order_item", "variant", "r"),
    edge("order_item", "orders", "c"),
    edge("review", "product", "c"),
    edge("product", "weaver", "r"),
    edge("hero_slide", "product", "n", { required: false }),
  ];

  it("follows restrict and cascade keys and puts children first", () => {
    const plan = planDeletes(base);
    const order = plan.order;
    expect(order.indexOf("order_item")).toBeLessThan(order.indexOf("variant"));
    expect(order.indexOf("variant")).toBeLessThan(order.indexOf("product"));
    expect(order.indexOf("product")).toBeLessThan(order.indexOf("weaver"));
    expect(order).toContain("review");
  });

  it("only clears set-null links and keeps those rows", () => {
    const plan = planDeletes(base);
    expect(plan.order).not.toContain("hero_slide");
    expect(plan.nulled).toEqual([{ table: "hero_slide", column: "product_id", parent: "product" }]);
  });

  it("clears an optional link from protected data that would block a delete, and says so", () => {
    const plan = planDeletes([...base, edge("staff_user", "weaver", "r", { required: false })]);
    expect(plan.detach).toEqual([{ table: "staff_user", column: "weaver_id", parent: "weaver" }]);
    expect(plan.order).not.toContain("staff_user");
  });

  it("refuses when protected data would be deleted", () => {
    expect(() => planDeletes([...base, edge("customer", "orders", "c")])).toThrow(/protected data/);
    expect(() => planDeletes([...base, edge("staff_user", "weaver", "r", { required: true })])).toThrow(/protected data/);
  });

  it("refuses a circular reference", () => {
    expect(() => planDeletes([...base, edge("product", "variant", "r")])).toThrow(/circular/);
  });
});

describe("rows from several batches", () => {
  it("encodes and decodes the batch with the row", () => {
    expect(decodeRow(encodeRow(2, 5))).toEqual({ batchNumber: 2, row: 5 });
    expect(humaniseRows(`repeats row ${encodeRow(3, 17)} and row 4`)).toBe("repeats batch-3 row 17 and row 4");
  });
});

describe("expected totals", () => {
  it("lists every total that differs and ignores flags that were not given", () => {
    const v = {
      plan: { products: [{ variants: [1, 2] }, { variants: [1] }], weavers: [{}] },
      assets: { stats: { portfolioImages: 3, productImages: 4, variations: 10, tryOnVariations: 1 } },
    } as never;
    expect(checkExpectations(v, { "expect-products": "2", "expect-skus": "3" })).toEqual([]);
    expect(checkExpectations(v, { "expect-products": "100", "expect-tryon": "1" })).toEqual(["products: expected 100, found 2"]);
  });
});

describe("bounded concurrency", () => {
  it("never runs more than the limit at once and keeps the order", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6, 7, 8], 3, async (n) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
    expect(peak).toBeLessThanOrEqual(3);
  });
});

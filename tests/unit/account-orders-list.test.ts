import { describe, expect, it } from "vitest";
import { formatCount } from "@/lib/number";
import { cmToQuarterInches, inchesToCm, readUnit, showQuarters, addressLabelOf, addressInput } from "@/modules/account/rules";
import { filterStatement, hasStatementFilter, readStatementQuery } from "@/modules/loyalty/statement";
import { filterOrders, orderListHref, paginate, readOrderQuery, type ListedOrder } from "@/modules/orders/list";
import { eligibilityOf, filterReturnLines, groupByOrder, readReturnsQuery, refundStateOf } from "@/modules/returns/view";

const order = (n: number, over: Partial<ListedOrder> = {}): ListedOrder => ({
  id: `id-${n}`,
  number: `HH-${String(n).padStart(6, "0")}`,
  stage: "DELIVERED",
  placedOn: "2026-11-10",
  placedLabel: "10 November 2026",
  itemCount: 1,
  totalPaise: 100000,
  names: ["Kanjeevaram Silk Saree"],
  thumbs: [],
  ...over,
});
const q = (over: Record<string, string> = {}) => readOrderQuery(over);

describe("Indian number format", () => {
  it("groups the way India writes numbers", () => {
    expect(formatCount(2877)).toBe("2,877");
    expect(formatCount(125000)).toBe("1,25,000");
    expect(formatCount(0)).toBe("0");
  });
});

describe("order list filters", () => {
  const rows = [order(7, { names: ["Banarasi Saree"] }), order(12, { stage: "PACKED", placedOn: "2026-12-01" }), order(13, { stage: "CANCELLED", placedOn: "2026-12-05" })];
  it("finds an order by its number in any form", () => {
    for (const text of ["HH-000012", "000012", "12", "hh-12"]) expect(filterOrders(rows, q({ q: text })).map((o) => o.id)).toEqual(["id-12"]);
  });
  it("finds an order by a product name", () => {
    expect(filterOrders(rows, q({ q: "banarasi" })).map((o) => o.id)).toEqual(["id-7"]);
  });
  it("filters by status, with 'in progress' meaning not yet delivered or cancelled", () => {
    expect(filterOrders(rows, q({ status: "active" })).map((o) => o.id)).toEqual(["id-12"]);
    expect(filterOrders(rows, q({ status: "cancelled" })).map((o) => o.id)).toEqual(["id-13"]);
  });
  it("filters by date, both ends included", () => {
    expect(filterOrders(rows, q({ from: "2026-12-01", to: "2026-12-01" })).map((o) => o.id)).toEqual(["id-12"]);
    expect(filterOrders(rows, q({ from: "2026-12-02" })).map((o) => o.id)).toEqual(["id-13"]);
  });
  it("ignores values it does not understand", () => {
    expect(q({ status: "bogus", from: "yesterday", page: "-3" })).toEqual({ q: "", status: "all", from: "", to: "", page: 1 });
  });
  it("paginates and keeps the page valid", () => {
    const many = Array.from({ length: 20 }, (_, i) => i);
    expect(paginate(many, 1).pages).toBe(3);
    expect(paginate(many, 99).page).toBe(3);
    expect(paginate(many, 3).rows).toHaveLength(4);
    expect(paginate([], 1)).toMatchObject({ page: 1, pages: 1, total: 0 });
  });
  it("builds page links that keep the filters", () => {
    expect(orderListHref(q({ q: "silk", status: "delivered" }), 2)).toBe("/account/orders?q=silk&status=delivered&page=2");
    expect(orderListHref(q(), 1)).toBe("/account/orders");
  });
});

describe("returns page grouping and filters", () => {
  const line = (orderId: string, block: string | null, refund: string | null) => ({ orderId, orderNumber: orderId, deliveredLabel: "d", block, request: refund === "none" ? { refund: null } : refund ? { refund: { status: refund } } : null });
  const lines = [line("A", null, null), line("A", "WINDOW_CLOSED", null), line("B", "ACTIVE", "COMPLETED"), line("B", "ACTIVE", "none"), line("C", "CANCELLED", null)];
  it("sorts a line into eligible, requested or expired", () => {
    expect(lines.map(eligibilityOf)).toEqual(["eligible", "expired", "requested", "requested", "expired"]);
  });
  it("reads where the refund stands", () => {
    expect(refundStateOf(lines[2])).toBe("completed");
    expect(refundStateOf(lines[3])).toBe("none");
    expect(refundStateOf({ block: "ACTIVE", request: { refund: { status: "PROCESSING" } } })).toBe("pending");
    expect(refundStateOf({ block: "ACTIVE", request: { refund: { status: "DECLINED" } } })).toBe("declined");
  });
  it("filters and groups by order", () => {
    expect(filterReturnLines(lines, readReturnsQuery({ show: "eligible" }))).toHaveLength(1);
    expect(filterReturnLines(lines, readReturnsQuery({ refund: "completed" }))).toHaveLength(1);
    const groups = groupByOrder(lines);
    expect(groups.map((g) => g.orderId)).toEqual(["A", "B", "C"]);
    expect(groups[0].buckets.eligible).toHaveLength(1);
    expect(groups[0].buckets.expired).toHaveLength(1);
    expect(groups[1].buckets.requested).toHaveLength(2);
  });
});

describe("points statement filters", () => {
  const rows = [
    { at: new Date("2026-12-01T10:00:00Z"), kind: "EARN" },
    { at: new Date("2026-11-20T10:00:00Z"), kind: "REDEEM" },
    { at: new Date("2026-11-30T20:00:00Z"), kind: "EARN" }, // 1 December in India
  ];
  it("filters by kind and by India calendar day", () => {
    expect(filterStatement(rows, readStatementQuery({ kind: "EARN" }))).toHaveLength(2);
    expect(filterStatement(rows, readStatementQuery({ from: "2026-12-01" }))).toHaveLength(2);
    expect(filterStatement(rows, readStatementQuery({ to: "2026-11-25" }))).toHaveLength(1);
  });
  it("knows when a filter is set", () => {
    expect(hasStatementFilter(readStatementQuery({}))).toBe(false);
    expect(hasStatementFilter(readStatementQuery({ kind: "EXPIRE" }))).toBe(true);
    expect(readStatementQuery({ kind: "NOPE" }).kind).toBe("");
  });
});

describe("measurement units", () => {
  it("converts inches to centimetres and back to the nearest quarter inch", () => {
    expect(inchesToCm(36.25)).toBe(92.1);
    expect(cmToQuarterInches(92)).toBe(36.25);
    expect(cmToQuarterInches(inchesToCm(30))).toBe(30);
  });
  it("shows saved quarter-inches in the chosen unit", () => {
    expect(showQuarters(145, "in")).toBe("36.25");
    expect(showQuarters(145, "cm")).toBe("92.1");
    expect(readUnit("cm")).toBe("cm");
    expect(readUnit("miles")).toBe("in");
  });
});

describe("address labels", () => {
  it("reads old city labels as Other", () => {
    expect(addressLabelOf("Home")).toBe("Home");
    expect(addressLabelOf("Mumbai")).toBe("Other");
  });
  const base = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 MG Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
  it("accepts the three labels and rejects others", () => {
    expect(addressInput.safeParse({ ...base, label: "Office" }).success).toBe(true);
    expect(addressInput.safeParse({ ...base, label: "Villa" }).success).toBe(false);
    expect(addressInput.parse(base).label).toBe("Other");
  });
});

import { describe, expect, it } from "vitest";
import { RECENT_LIMIT, putBack, readVisit, viewed, without } from "@/modules/recent/history";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const C = id(3);

describe("recently viewed ordering", () => {
  it("keeps the newest first, each once", () => {
    expect([A, B, A].reduce(viewed, [] as string[])).toEqual([A, B]);
  });
  it("leaves the others in order when one is opened again", () => {
    expect(viewed([A, B, C], C)).toEqual([C, A, B]);
  });
  it("undoes a removal at the original position", () => {
    expect(putBack(without([A, B, C], B), B, 1)).toEqual([A, B, C]);
  });
  it("does not duplicate a piece reopened before Undo", () => {
    expect(putBack(viewed(without([A, B, C], B), B), B, 1)).toEqual([B, A, C]);
  });
  it("holds a bounded list", () => {
    const many = Array.from({ length: RECENT_LIMIT + 5 }, (_, i) => id(i)).reduce(viewed, [] as string[]);
    expect(many).toHaveLength(RECENT_LIMIT);
  });
});

describe("recently viewed visit", () => {
  const stored = { owner: "guest", ids: [A, B] };
  it("is kept within the same visit", () => {
    expect(readVisit(stored, "guest").ids).toEqual([A, B]);
  });
  it("starts fresh after sign-in, sign-out, expiry or an account switch", () => {
    expect(readVisit(stored, "one").ids).toEqual([]);
    expect(readVisit({ owner: "one", ids: [A] }, "two").ids).toEqual([]);
    expect(readVisit({ owner: "one", ids: [A] }, "guest").ids).toEqual([]);
  });
  it("drops anything that is not a product ID", () => {
    expect(readVisit({ owner: "guest", ids: ["/evil", 4, A, A] }, "guest").ids).toEqual([A]);
    expect(readVisit("nonsense", "guest").ids).toEqual([]);
  });
});

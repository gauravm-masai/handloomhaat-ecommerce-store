import { describe, expect, it } from "vitest";
import { clashes, isChanged, profileSchema, rebase, type ProfileDraft } from "@/modules/artisans/profile-rules";

const a = { id: "7f1f0a52-6c0e-4f3b-9a57-0c7a2f1f6b11", altText: "A loom", caption: "" };
const b = { id: "0d2b8a0e-2f7c-4a53-8a3e-6b6f0e6a9c22", altText: "A border", caption: "" };
const theirs = { id: "5a0c1f44-9b1d-4e0a-8f2b-3c4d5e6f7a33", altText: "New", caption: "" };
const base: ProfileDraft = { name: "Meena", location: "Pochampally", state: "Telangana", specialities: "Ikat", story: "Old story.", photos: [a, b], removed: [] };

describe("saving after someone else did", () => {
  it("keeps what I changed, takes the rest and names the clashes", () => {
    const mine = { ...base, story: "My story.", photos: [{ ...a, caption: "Mine" }, b] };
    const latest = { ...base, story: "Their story.", location: "Koyalagudem", photos: [a, { ...b, altText: "Better border" }, theirs] };
    expect(clashes(base, mine, latest)).toEqual(["story"]);
    expect(rebase(base, mine, latest)).toMatchObject({
      story: "My story.",
      location: "Koyalagudem",
      photos: [{ ...a, caption: "Mine" }, { ...b, altText: "Better border" }, theirs],
    });
  });

  it("keeps my order and removal, and never drops a photo I had not seen", () => {
    const reordered = { ...base, photos: [b, a] };
    expect(rebase(base, reordered, { ...base, photos: [a, b, theirs] }).photos).toEqual([b, a, theirs]);
    const removedA = { ...base, photos: [b], removed: [a.id] };
    expect(rebase(base, removedA, { ...base, photos: [a, b, theirs] }).photos).toEqual([b, theirs]);
  });

  it("notices a change and refuses a photo with no description", () => {
    expect(isChanged(base, { ...base })).toBe(false);
    expect(isChanged(base, { ...base, photos: [b, a] })).toBe(true);
    const result = profileSchema.safeParse({ ...base, photos: [{ ...a, altText: " " }] });
    expect(result.error?.issues[0]?.path[0]).toBe("photos");
  });
});

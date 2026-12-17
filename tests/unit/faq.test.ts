import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAQ_TOPICS, faqEntries, searchFaq, type FaqTopic } from "@/modules/content/faq";

const words = new Map((JSON.parse(readFileSync("data/content/strings.json", "utf8")) as { key: string; text: string }[]).map((r) => [r.key, r.text]));
const read = (key: string) => words.get(key) ?? "";
const entries = faqEntries(read);
const names = Object.fromEntries(FAQ_TOPICS.map((t) => [t, read(`faq.topic.${t}`)])) as Record<FaqTopic, string>;
const ids = (query: string) => searchFaq(entries, query, names).map((e) => e.id);

describe("FAQ", () => {
  it("publishes all 30 entries with search words", () => {
    expect(entries).toHaveLength(30);
    expect(entries.filter((e) => !e.aliases)).toEqual([]);
  });

  it("leaves out an entry with no answer", () => {
    expect(faqEntries((k) => (k === "after.faq.cancel.a" ? "" : read(k)))).toHaveLength(29);
  });

  it("finds the popular searches' questions", () => {
    expect(ids("Track my order")).toContain("track");
    expect(ids("Return window")).toContain("return");
    expect(ids("Custom colour")).toContain("colour");
  });

  it("ignores case, punctuation and spelling of colour, and knows aliases", () => {
    expect(ids("COLOR?")).toEqual(ids("colour"));
    expect(ids("cod")).toContain("payment");
    expect(ids("gift coupon")).toContain("refund");
  });

  it("returns nothing for an unknown phrase", () => {
    expect(ids("zeppelin hangar")).toEqual([]);
  });
});

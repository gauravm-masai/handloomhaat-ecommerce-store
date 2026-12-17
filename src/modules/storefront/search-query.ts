// What a shopper's typed words mean, with no database and no AI, so guests get
// the same search and it is tested alone. "under ₹5,000" becomes a price limit,
// common spellings are folded together, and filler words are dropped.

/** A price limit in whole rupees. */
export type Limit = { rupees: number; inclusive: boolean };

export type Search = {
  words: string[];
  min: Limit | null;
  max: Limit | null;
  /** Words about season or weight. The catalogue records neither, so they narrow nothing and the shopper is told. */
  unknown: string[];
};

const SPELLINGS: Record<string, string> = {
  sari: "saree",
  saris: "saree",
  sarie: "saree",
  sarees: "saree",
  kanjivaram: "kanjeevaram",
  kanchivaram: "kanjeevaram",
  kanchipuram: "kanjeevaram",
  kanjeevram: "kanjeevaram",
  benarasi: "banarasi",
  benarsi: "banarasi",
  banarsi: "banarasi",
  pochampalli: "pochampally",
  chanderri: "chanderi",
  kurtas: "kurta",
  kurti: "kurta",
  shirts: "shirt",
  shawls: "shawl",
  stoles: "stole",
  blouses: "blouse",
  dupattas: "dupatta",
  color: "colour",
};

const FILLER = new Set(
  "a an and are best buy by can colour cost find for give i in is it looking me my need of on or please price priced rupee rupees rs inr show some something that the to want wear with".split(" "),
);
const UNKNOWN = new Set(["summer", "monsoon", "lightweight", "heavyweight"]);

const AMOUNT = String.raw`(\d+(?:\.\d+)?)\s*(k\b|thousand\b|lakhs?\b)?`;
const amount = (n: string, unit: string | undefined) => Math.round(Number(n) * (!unit ? 1 : unit.startsWith("lakh") ? 100_000 : 1000));

const PHRASES: { words: string; side: "min" | "max"; inclusive: boolean }[] = [
  { words: "under|below|less than|cheaper than", side: "max", inclusive: false },
  { words: "up to|upto|within|at most|maximum|max", side: "max", inclusive: true },
  { words: "above|over|more than", side: "min", inclusive: false },
  { words: "at least|starting at|from|minimum|min", side: "min", inclusive: true },
];

export function parseSearch(q: string): Search {
  let text = q
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/₹|\brs\.?(?=\s*\d)|\binr(?=\s*\d)/g, " ")
    .replace(/\blight[\s-]weight\b/g, "lightweight");
  let min: Limit | null = null;
  let max: Limit | null = null;

  text = text.replace(new RegExp(String.raw`\bbetween\s+${AMOUNT}\s*(?:and|to|-)\s*${AMOUNT}`, "g"), (_, a, ua, b, ub) => {
    min = { rupees: amount(a, ua), inclusive: true };
    max = { rupees: amount(b, ub), inclusive: true };
    return " ";
  });
  for (const phrase of PHRASES) {
    text = text.replace(new RegExp(String.raw`\b(?:${phrase.words})\s+${AMOUNT}`, "g"), (_, n, unit) => {
      const limit = { rupees: amount(n, unit), inclusive: phrase.inclusive };
      if (phrase.side === "max") max = limit;
      else min = limit;
      return " ";
    });
  }

  const words: string[] = [];
  const unknown: string[] = [];
  for (const raw of text.split(/[^\p{L}\p{N}]+/u)) {
    const word = SPELLINGS[raw] ?? raw;
    if (!word || FILLER.has(word)) continue;
    const list = UNKNOWN.has(word) ? unknown : words;
    if (!list.includes(word)) list.push(word);
  }
  return { words, min, max, unknown };
}

/** The words of a piece of catalogue text, for matching. */
export const tokenise = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** A search word matches a whole word, or the start of one, so "red" never finds "embroidered". */
export function wordMatches(word: string, tokens: string[]): boolean {
  const singular = word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : null;
  return tokens.some((t) => t === word || t === singular || (word.length >= 3 && t.startsWith(word)));
}

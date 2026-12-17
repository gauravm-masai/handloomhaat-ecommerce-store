// The FAQ's order and topics. The words live in ui_string, so this file holds none.

export const FAQ_TOPICS = ["craft", "custom", "pay", "delivery", "returns", "account", "ai", "support"] as const;
export type FaqTopic = (typeof FAQ_TOPICS)[number];

export type FaqEntry = { id: string; topic: FaqTopic; question: string; answer: string; aliases: string };

/** Answers the Help page also shows. Both read the same after.faq.* strings, so they cannot disagree. */
export const HELP_FAQ_IDS = ["ship", "cancel", "return", "refund", "human"] as const;

const ORDER: [string, FaqTopic][] = [
  ["track", "delivery"], ["return", "returns"], ["cancel", "returns"], ["cost", "delivery"], ["payment", "pay"],
  ["colour", "custom"], ["passport", "craft"], ["care", "craft"], ["blouse", "craft"], ["stitching", "custom"],
  ["sizes", "custom"], ["failed", "pay"], ["invoice", "pay"], ["offer", "pay"], ["ship", "delivery"],
  ["gift", "delivery"], ["billing", "delivery"], ["request", "returns"], ["refund", "returns"], ["browse", "account"],
  ["password", "account"], ["membership", "account"], ["points", "account"], ["quota", "ai"], ["tryon", "ai"],
  ["photo", "ai"], ["manual", "ai"], ["human", "support"], ["guest", "support"], ["attachment", "support"],
];

/** An entry is published only while it has both a question and an answer. */
export function faqEntries(read: (key: string) => string): FaqEntry[] {
  const shared = new Set<string>(HELP_FAQ_IDS);
  return ORDER.flatMap(([id, topic]) => {
    const base = shared.has(id) ? `after.faq.${id}` : `faq.item.${id}`;
    const question = read(`${base}.q`);
    const answer = read(`${base}.a`);
    return question && answer ? [{ id, topic, question, answer, aliases: read(`faq.item.${id}.k`) }] : [];
  });
}

const STOP_WORDS = new Set(["my", "a", "an", "the", "can", "i", "do", "how", "to", "is", "what", "where", "for", "of", "are"]);

const normalise = (text: string) => text.toLowerCase().replace(/colour/g, "color").replace(/[^a-z0-9]+/g, " ").trim();

/** Every meaningful word must appear in the question, answer, topic name or aliases. */
export function searchFaq(entries: FaqEntry[], query: string, topicNames: Record<FaqTopic, string>): FaqEntry[] {
  const words = normalise(query).split(" ").filter((w) => w && !STOP_WORDS.has(w));
  return entries.filter((e) => {
    const text = normalise([topicNames[e.topic], e.question, e.answer, e.aliases].join(" "));
    return words.every((w) => text.includes(w));
  });
}

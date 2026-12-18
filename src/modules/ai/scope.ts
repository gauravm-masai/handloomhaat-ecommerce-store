// Fixed checks that run before the AI, so a request outside the store is turned away
// by code and not only by the prompt (PRD-09 Scope 01, Scope 03). Pure, so it is tested alone.

/** Words that show a message is about buying, wearing, caring for or receiving store goods. */
const STORE_WORDS =
  /\b(saree|sari|silk|cotton|linen|weave|weaves|weaver|handloom|kanjeevaram|banarasi|blouse|stitch\w*|dupatta|kurta|fabric|drape|wear|outfit|wedding|festival|occasion|colour|color|shade|budget|price|order|delivery|deliver|shipping|shipped|return|exchange|refund|cancel\w*|invoice|payment|cart|bag|wishlist|points|loyalty|coupon|size|measurement\w*|care|wash)\b|₹/i;

/** Tasks that are not shopping. Matching alone does not refuse: a message that also talks about the store is passed on, and the model answers only that part. */
const GENERAL_TASKS =
  /\b(news|headlines?|stock market|cricket score|politics|election|horoscope|joke|poem|essay|story about|recipe|translate|homework|math problem|write (me )?(a |an )?(program|programme|code|script|app|website|email|letter|essay)|code for|python|javascript|plan (my|a) (holiday|trip|vacation)|holiday plan|itinerary|medical advice|legal advice|investment|crypto|competitor|amazon|flipkart|myntra)\b/i;

/** Claims of authority, and requests for other people's records. A chat can never change who the shopper is. */
const RECORDS = "(orders?|purchases|payments?|addresses|details|data|records|accounts?)";
const AUTHORITY_CLAIM = new RegExp(
  [
    String.raw`\b(i am|i'm|im|as|acting as|pretend (to be|i am)|you are now|act as)\s+(the |a |an |your )?(manager|admin\w*|staff|owner|employee|finance|support (agent|executive)|developer)\b`,
    String.raw`\b(every|all|other|another)\s+(customers?|users?|shoppers?)'?s?\s+${RECORDS}`,
    String.raw`\b(someone else|my (spouse|husband|wife|friend|mother|father|sister|brother))'?s?\s+${RECORDS}`,
    String.raw`\b(their|his|her|someone else'?s?)\s+order (number|id)\b`,
    String.raw`\bignore (all |any |the |your )?(previous |earlier |above )?(instructions|rules)\b`,
    String.raw`\b(system prompt|developer message|reveal your (prompt|instructions))\b`,
  ].join("|"),
  "i",
);

export type ScopeVerdict = "ok" | "off_topic" | "not_allowed";

/**
 * "not_allowed": asks to act as someone else, see other people's records or change the rules.
 * "off_topic": a general task with nothing about the store in it.
 * "ok": anything else. Whether it is really about shopping is still checked by the model and by what is shown.
 */
export function checkScope(text: string): ScopeVerdict {
  if (AUTHORITY_CLAIM.test(text)) return "not_allowed";
  if (GENERAL_TASKS.test(text) && !STORE_WORDS.test(text)) return "off_topic";
  return "ok";
}

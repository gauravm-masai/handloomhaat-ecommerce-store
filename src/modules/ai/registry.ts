// The list of every AI feature HandloomHaat is allowed to run (PRD-09 AUTH-04, GOV-04).
// A feature that is not in this list cannot call the AI. A new one starts switched off
// until its purpose, data, consent, retention and tests are agreed and it is turned on here.

export type Audience = "customer" | "public" | "staff";
export type Consent = "ai" | "tryOn" | "none";
export type Allowance = "shared" | "tryOn" | "none";
export type Retention = "request-only" | "ticket-redacted" | "public-content";

export type AiFeature = {
  purpose: string;
  /** Who may trigger it. "customer" means a signed-in, active shopper. "public" content is made by the system, never for a visitor. */
  audience: Audience;
  consent: Consent;
  allowance: Allowance;
  retention: Retention;
  /** Only the data the model may be sent, written as a short list. Never names, contacts, addresses or measurements. */
  sends: string;
  /** What the feature may do with the answer. The model is never given a tool. */
  actions: "none";
  /** Switched on unless the manager turns it off. A new feature is false until approved. */
  enabledByDefault: boolean;
};

export const AI_FEATURES = {
  support_chat: { purpose: "Answer a shopper's questions about their own order, using fixed facts", audience: "customer", consent: "ai", allowance: "shared", retention: "ticket-redacted", sends: "published policies and the shopper's own order facts", actions: "none", enabledByDefault: true },
  stylist: { purpose: "Recommend visible products for an occasion and budget", audience: "customer", consent: "ai", allowance: "shared", retention: "request-only", sends: "preferences, visible catalogue, optional consented picture", actions: "none", enabledByDefault: true },
  image_search: { purpose: "Find visible products that look like a reference picture", audience: "customer", consent: "ai", allowance: "shared", retention: "request-only", sends: "consented picture and visible catalogue", actions: "none", enabledByDefault: true },
  colour_preview: { purpose: "Show a catalogue photo in another shade", audience: "customer", consent: "ai", allowance: "shared", retention: "request-only", sends: "catalogue photo and a shade", actions: "none", enabledByDefault: true },
  colour_words: { purpose: "Turn colour words into a shade", audience: "customer", consent: "ai", allowance: "shared", retention: "request-only", sends: "the colour words", actions: "none", enabledByDefault: true },
  try_on: { purpose: "Illustrate a saree on the shopper's own consented photo", audience: "customer", consent: "tryOn", allowance: "tryOn", retention: "request-only", sends: "consented adult photo and the garment photo", actions: "none", enabledByDefault: true },
  weave_story: { purpose: "Write the public 50-word story of a weave", audience: "public", consent: "none", allowance: "none", retention: "public-content", sends: "weave, state and catalogue craft notes", actions: "none", enabledByDefault: true },
  review_summary: { purpose: "Summarise published reviews of one product", audience: "public", consent: "none", allowance: "none", retention: "public-content", sends: "published review text and ratings", actions: "none", enabledByDefault: true },
  // Planned. Registered so they are visible, and off until they are approved (PRD-09 section 3).
  internal_assistance: { purpose: "Help a staff member with an assigned task", audience: "staff", consent: "none", allowance: "none", retention: "request-only", sends: "nothing yet", actions: "none", enabledByDefault: false },
} as const satisfies Record<string, AiFeature>;

export type FeatureId = keyof typeof AI_FEATURES;

export const isFeatureId = (id: string): id is FeatureId => Object.hasOwn(AI_FEATURES, id);

/** The setting a manager changes to switch one feature on or off. */
export const featureSettingKey = (id: FeatureId) => `ai.feature.${id}`;
/** The setting that pauses every AI feature at once. The AI_PAUSED environment variable does the same. */
export const PAUSE_SETTING_KEY = "ai.paused";

export type FeatureState = "on" | "paused" | "off" | "unregistered";

/**
 * Whether a feature may run. Pure: the stored settings are passed in. Anything
 * unknown or unreadable is "off", never "on" (deny by default).
 */
export function decideFeature(id: string, settings: { paused: unknown; feature: unknown }, envPaused: boolean): FeatureState {
  if (!isFeatureId(id)) return "unregistered";
  if (envPaused || settings.paused === true) return "paused";
  const wanted = settings.feature === true || settings.feature === false ? settings.feature : AI_FEATURES[id].enabledByDefault;
  return wanted ? "on" : "off";
}

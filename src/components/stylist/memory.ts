// The conversation, held in this tab's memory and nowhere else. It stays while
// the shopper moves between pages, and is gone on reload, sign-out, "New
// conversation", or when another account opens the stylist. Nothing is written
// to the database or to browser storage.

import type { Prefs } from "@/modules/stylist/rules";
import type { StylistCard } from "@/modules/stylist/service";

export type Conversation = {
  viewer: string;
  messages: { from: "you" | "stylist"; text: string }[];
  prefs: Prefs;
  cards: StylistCard[];
  look: boolean;
  total: string | null;
  anchor: { slug: string; name: string } | null;
};

export const emptyConversation = (viewer: string): Conversation => ({ viewer, messages: [], prefs: {}, cards: [], look: false, total: null, anchor: null });

let held: Conversation | null = null;

export function recall(viewer: string): Conversation {
  if (held && held.viewer !== viewer) held = null;
  return held ?? emptyConversation(viewer);
}
export function remember(conversation: Conversation) {
  held = conversation;
}
export function forget() {
  held = null;
}
